"""Local OSS launch planner and fictional protocol adapter; never launches a third-party process."""
import argparse,hashlib,json,os,re,sys
from pathlib import Path
from typing import Any

SCHEMA="iyun-oss-runtime-v1"
POLICY={"rankable":False,"gold_approved":False,"real_runtime_verified":False,"remote":False}
UPSTREAM={"local_runner.py":"7322bdd9fbe8af71195dda73e2c9a0f4f6ae97eb0942371d03a3cfe5aa7884b8","evidence.py":"a02f0d8efb378223365a4f90172c715efcaa8c285bb824bf247baca1ff4f813e","ledger.py":"dd7f6f71550b7e1782606f828be900e6bcd84bd8f8c443681202fcc513f9b54f"}
OFFLINE_ENV={"HF_HUB_OFFLINE":"1","TRANSFORMERS_OFFLINE":"1","HF_DATASETS_OFFLINE":"1","HF_HUB_DISABLE_TELEMETRY":"1","VLLM_DO_NOT_TRACK":"1","DO_NOT_TRACK":"1","VLLM_NO_USAGE_STATS":"1"}
FIXTURE="This is a fictional software protocol check. Return JSON containing status=ready and evidence_ids=[E1]. E1 is fictional. No external tools."
RESPONSE_SCHEMA={"type":"object","properties":{"status":{"type":"string","enum":["ready","abstain"]},"evidence_ids":{"type":"array","items":{"type":"string","enum":["E1"]},"maxItems":1}},"required":["status","evidence_ids"],"additionalProperties":False}
class Invalid(ValueError):pass
def require(x,msg):
    if not x:raise Invalid(msg)
def canonical(x):return json.dumps(x,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False).encode()
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(p):
    h=hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda:f.read(1<<20),b""):h.update(b)
    return h.hexdigest()
def exact(obj,fields):
    require(type(obj) is dict and set(obj)==set(fields.split()),"unexpected fields")
def path_at(root,rel,directory=False):
    require(type(rel) is str and rel and not rel.startswith("/") and "\\" not in rel and all(x not in ("",".","..") for x in rel.split("/")),"unsafe relative path")
    p=root
    for part in rel.split("/"):
        p=p/part; require(not p.is_symlink(),"symlink denied")
    require(p.is_dir() if directory else p.is_file(),"missing expected local artifact")
    return p
def check_pin(root,pin):
    exact(pin,"path bytes sha256")
    require(type(pin["bytes"]) is int and pin["bytes"]>0 and type(pin["sha256"]) is str and re.fullmatch("[a-f0-9]{64}",pin["sha256"]),"invalid pin")
    p=path_at(root,pin["path"])
    require(p.stat().st_size==pin["bytes"] and digest(p)==pin["sha256"],"artifact pin mismatch")
    return p
def pin(root,rel):
    p=path_at(root,rel);return {"path":rel,"bytes":p.stat().st_size,"sha256":digest(p)}
def unique_json_pairs(pairs):
    obj={}
    for k,v in pairs:
        require(k not in obj,"duplicate json key");obj[k]=v
    return obj
def read_json(p):
    require(p.stat().st_size<=2**20,"oversized configuration")
    return json.loads(p.read_text(encoding="utf-8"),object_pairs_hook=unique_json_pairs,parse_constant=lambda x: (_ for _ in ()).throw(Invalid("nonfinite json")))
def build(cfg,root):
    root=Path(root)
    require(root.is_absolute() and root.is_dir() and not root.is_symlink() and root.resolve()==root,"absolute canonical private root required")
    exact(cfg,"schema engine model_id port context runtime listener_executable_sha256 version_receipt model_path template model_files operator")
    require(cfg["schema"]==SCHEMA and cfg["engine"] in ("llama.cpp","vllm"),"unsupported engine")
    require(type(cfg["model_id"]) is str and re.fullmatch("[A-Za-z0-9_.-]{1,96}",cfg["model_id"]),"invalid exact alias")
    require(type(cfg["port"]) is int and 1024<=cfg["port"]<=65535 and type(cfg["context"]) is int and 256<=cfg["context"]<=131072,"unsafe port/context")
    exact(cfg["operator"],"trusted_installed_runtime offline_egress_verified receipt_version")
    require(cfg["operator"]["trusted_installed_runtime"] is True and cfg["operator"]["offline_egress_verified"] is True,"missing operator attestation")
    require(type(cfg["operator"]["receipt_version"]) is str and re.fullmatch("[A-Za-z0-9_.+-]{1,80}",cfg["operator"]["receipt_version"]),"invalid exact release/version")
    require(type(cfg["listener_executable_sha256"]) is str and re.fullmatch("[a-f0-9]{64}",cfg["listener_executable_sha256"]),"expected listener executable hash required")
    binp=check_pin(root,cfg["runtime"])
    require(os.access(binp,os.X_OK),"runtime executable is not executable")
    receipt=check_pin(root,cfg["version_receipt"])
    version=read_json(receipt)
    require(version=={"engine":cfg["engine"],"version":cfg["operator"]["receipt_version"],"runtime_sha256":cfg["runtime"]["sha256"],"operator_attested":True},"version receipt mismatch")
    entries=cfg["model_files"]
    require(type(entries) is list and 5<=len(entries)<=1000,"invalid file list")
    rolepaths={}; seen=set()
    for f in entries:
        exact(f,"role path bytes sha256")
        require(f["role"] in ("weights","config","tokenizer","license","template","other") and f["path"] not in seen,"invalid artifact role/duplicate")
        seen.add(f["path"]);check_pin(root,{k:f[k] for k in ("path","bytes","sha256")})
        rolepaths.setdefault(f["role"],[]).append(f["path"])
    require({"weights","config","tokenizer","license","template"}<=set(rolepaths),"missing artifacts")
    require(rolepaths["template"]==[cfg["template"]],"template must be exact pinned artifact")
    template=path_at(root,cfg["template"])
    if cfg["engine"]=="llama.cpp":
        model=path_at(root,cfg["model_path"])
        require(cfg["listener_executable_sha256"]==cfg["runtime"]["sha256"],"llama listener must be exact runtime binary")
        require(binp.name=="llama-server" and model.suffix.lower()==".gguf" and rolepaths["weights"]==[cfg["model_path"]],"single-file llama-server GGUF only")
        with model.open("rb") as f: require(f.read(4)==b"GGUF","invalid GGUF magic")
        argv=[str(binp),"--model",str(model),"--alias",cfg["model_id"],"--host","127.0.0.1","--port",str(cfg["port"]),"--ctx-size",str(cfg["context"]),"--jinja","--chat-template-file",str(template),"--no-webui","--no-agent","--no-ui-mcp-proxy"]
    else:
        model=path_at(root,cfg["model_path"],True)
        require(binp.name=="vllm","expected preinstalled vllm executable")
        model_files=set()
        for p in model.rglob("*"):
            require(not p.is_symlink(),"model subtree symlink denied")
            if p.is_dir():continue
            require(p.is_file() and (p.suffix.lower() in (".safetensors",".json",".txt",".model",".jinja",".md",".tiktoken") or p.name.lower() in ("license","notice")),"unapproved model subtree file type")
            model_files.add(p.relative_to(root).as_posix())
        require(model_files<=seen and all(p.startswith(cfg["model_path"]+"/") and p.endswith(".safetensors") for p in rolepaths["weights"]),"model subtree must be fully pinned safetensors")
        cfile=(model/"config.json").relative_to(root).as_posix()
        require(cfile in rolepaths["config"] and cfg["template"].startswith(cfg["model_path"]+"/"),"missing exact config/template in model directory")
        mconf=read_json(model/"config.json")
        require(type(mconf) is dict and not mconf.get("auto_map"),"custom remote model code not supported")
        for p in rolepaths["tokenizer"]:
            if p.endswith("tokenizer_config.json"):
                tk=read_json(path_at(root,p));require(type(tk) is dict and not tk.get("auto_map"),"custom tokenizer code not supported")
        require(any(p.startswith(cfg["model_path"]+"/") for p in rolepaths["tokenizer"]),"local tokenizer must be pinned")
        argv=[str(binp),"serve",str(model),"--tokenizer",str(model),"--served-model-name",cfg["model_id"],"--host","127.0.0.1","--port",str(cfg["port"]),"--max-model-len",str(cfg["context"]),"--load-format","safetensors","--generation-config","vllm","--chat-template",str(template),"--chat-template-content-format","string","--no-trust-remote-code","--no-trust-request-chat-template","--disable-log-requests","--disable-auto-tool-choice"]
    plan={"schema":SCHEMA,"engine":cfg["engine"],"exact_version":cfg["operator"]["receipt_version"],"runtime_sha256":cfg["runtime"]["sha256"],"listener_executable_sha256":cfg["listener_executable_sha256"],"version_receipt_sha256":cfg["version_receipt"]["sha256"],"model_id":cfg["model_id"],"port":cfg["port"],"argv":argv,"env_overrides":OFFLINE_ENV.copy(),"model_files":entries,"metadata_pin_required":True,"operator_attested":True,"policy":POLICY.copy()}
    plan["sha256"]=sha(canonical(plan))
    return plan
def request(engine,alias,structured):
    require(engine in ("llama.cpp","vllm"),"unsupported engine")
    require(type(alias) is str and re.fullmatch("[A-Za-z0-9_.-]{1,96}",alias),"bad alias")
    require(type(structured) is bool,"invalid mode")
    body={"model":alias,"messages":[{"role":"user","content":FIXTURE}],"temperature":0,"max_tokens":96,"stream":False}
    if structured:
        if engine=="llama.cpp":body["response_format"]={"type":"json_object","schema":RESPONSE_SCHEMA}
        else:body["response_format"]={"type":"json_schema","json_schema":{"name":"iyun_protocol","strict":True,"schema":RESPONSE_SCHEMA}}
    return body
def response_check(r,alias):
    require(type(r) is dict and r.get("model")==alias,"wrong model identity")
    c=r.get("choices");require(type(c) is list and len(c)==1 and type(c[0]) is dict,"wrong choice count")
    c=c[0];require(c.get("index")==0 and c.get("finish_reason")=="stop","truncated/nonstop output")
    msg=c.get("message");require(type(msg) is dict and msg.get("role")=="assistant" and type(msg.get("content")) is str and not msg.get("tool_calls") and not msg.get("function_call"),"bad assistant response")
    u=r.get("usage");require(type(u) is dict,"usage absent")
    a,b,t=[u.get(x) for x in ("prompt_tokens","completion_tokens","total_tokens")]
    require(all(type(x) is int and 0<x<=2_000_000 for x in (a,b,t)) and b<=96 and a+b==t,"bad usage")
    result=json.loads(msg["content"],object_pairs_hook=unique_json_pairs);exact(result,"status evidence_ids")
    require(result["status"] in ("ready","abstain") and (result["status"]=="ready" and result["evidence_ids"]==["E1"] or result["status"]=="abstain" and result["evidence_ids"]==[]),"invalid fictional evidence")
    return {"protocol_valid":True,"fictional_only":True,"result_sha256":sha(canonical(result)),"usage_reported":[a,b,t],"policy":POLICY.copy()}
def checked_runner(root):
    root=Path(root)
    for name,h in UPSTREAM.items():require(digest(path_at(root,name))==h,"upstream runner changed")
    sys.path.insert(0,str(root))
    import local_runner
    require(Path(local_runner.__file__).resolve()==(root/"local_runner.py").resolve(),"wrong upstream module")
    return local_runner
def probe(cfg,root,runner_path,pid,metadata_sha,structured):
    plan=build(cfg,root)
    require(type(pid) is int and pid>0 and type(metadata_sha) is str and re.fullmatch("[a-f0-9]{64}",metadata_sha),"invalid live identity")
    r=checked_runner(runner_path)
    proc=Path(f"/proc/{pid}/exe")
    # vLLM console script normally runs a Python interpreter; pin both the script and actual listener.
    runtime_sha=digest(proc)
    require(runtime_sha==plan["listener_executable_sha256"],"listener executable differs from operator pin")
    m={"id":plan["model_id"],"port":plan["port"],"listener_pid":pid,"listener_start_ticks":r.process_start(pid),"runtime_sha256":runtime_sha,"metadata_sha256":metadata_sha}
    # Refuse process that was not manually started with exact reviewed argv, including interpreter script path.
    args=Path(f"/proc/{pid}/cmdline").read_bytes().rstrip(b"\x00").split(b"\x00")
    args=[a.decode("utf-8","strict") for a in args]
    require(args==plan["argv"] or plan["engine"]=="vllm" and args[1:]==plan["argv"],"listener command differs from reviewed plan")
    if plan["engine"]=="llama.cpp":require(runtime_sha==plan["runtime_sha256"],"runtime identity mismatch")
    # operator attested network isolation; also require exact offline variables in this process
    env=dict(x.split(b"=",1) for x in Path(f"/proc/{pid}/environ").read_bytes().split(b"\x00") if b"=" in x)
    require(all(env.get(k.encode())==v.encode() for k,v in OFFLINE_ENV.items()),"required offline environment absent")
    denied=("HTTP_PROXY","HTTPS_PROXY","ALL_PROXY","http_proxy","https_proxy","all_proxy","HF_TOKEN","HUGGING_FACE_HUB_TOKEN","OPENAI_API_KEY","ANTHROPIC_API_KEY","VLLM_USE_MODELSCOPE","LLAMA_ARG_TOOLS","LLAMA_ARG_CONNECT","LLAMA_ARG_AGENT","LLAMA_ARG_MCP_SERVERS_CONFIG","LLAMA_ARG_MCP_SERVERS_JSON","PYTHONPATH")
    require(not any(env.get(k.encode()) for k in denied),"unexpected provider/proxy/plugin/tool environment")
    r.listener_runtime(m);r.model_metadata(m,30)
    payload=request(plan["engine"],plan["model_id"],structured)
    result=r.loopback_http(plan["port"],"POST","/v1/chat/completions",payload,120)
    r.listener_runtime(m);r.model_metadata(m,30)
    output=response_check(result,plan["model_id"])
    files=list(plan["model_files"])
    for item in (cfg["runtime"],cfg["version_receipt"]):
        require(item["path"] not in {f["path"] for f in files},"duplicate runner pin")
        files.append({"role":"other",**item})
    output["runner_model_fragment"]={**m,"files":files}
    output.update({"plan_sha256":plan["sha256"],"engine":plan["engine"],"structured":structured,"listener_executable_sha256":runtime_sha,"metadata_sha256":metadata_sha,"payload_sha256":sha(canonical(payload))})
    return output
def main():
    ap=argparse.ArgumentParser();sub=ap.add_subparsers(dest="cmd",required=True)
    for cmd in ("plan","probe"):
        p=sub.add_parser(cmd);p.add_argument("--config",type=Path,required=True);p.add_argument("--root",type=Path,required=True)
        if cmd=="probe":
            p.add_argument("--runner-path",type=Path,required=True);p.add_argument("--pid",type=int,required=True);p.add_argument("--metadata-sha",required=True);p.add_argument("--structured",action="store_true");p.add_argument("--confirm-fictional-probe",action="store_true",required=True)
    args=ap.parse_args()
    cfg=read_json(args.config)
    try: print(json.dumps(build(cfg,args.root) if args.cmd=="plan" else probe(cfg,args.root,args.runner_path,args.pid,args.metadata_sha,args.structured),indent=2,ensure_ascii=False))
    except (ValueError,OSError,RuntimeError):print("REJECTED: input/launch/response verification failed",file=sys.stderr);return 2
    return 0
if __name__=="__main__":sys.exit(main())
