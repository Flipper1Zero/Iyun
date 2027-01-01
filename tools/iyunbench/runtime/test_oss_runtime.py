import copy,json,tempfile,unittest,os
from pathlib import Path
import oss_runtime as o
class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name).resolve()
    def tearDown(self):self.tmp.cleanup()
    def f(self,p,b):
        pth=self.root/p;pth.parent.mkdir(parents=True,exist_ok=True);pth.write_bytes(b)
        return o.pin(self.root,p)
    def cfg(self,engine="llama.cpp"):
        runtime=self.f("bin/"+("llama-server" if engine=="llama.cpp" else "vllm"),b"fictional-not-executed")
        (self.root/runtime["path"]).chmod(0o700)
        version=self.f("version.json",o.canonical({"engine":engine,"version":"fictional-v1","runtime_sha256":runtime["sha256"],"operator_attested":True}))
        files=[]
        paths={"weights":"model/model.gguf" if engine=="llama.cpp" else "model/model.safetensors","config":"model/config.json","tokenizer":"model/tokenizer.json","license":"model/LICENSE","template":"model/chat.jinja"}
        for role,p in paths.items():files.append({"role":role,**self.f(p,b"GGUFmock" if p.endswith(".gguf") else b"{}")})
        return {"schema":o.SCHEMA,"engine":engine,"model_id":"fictional-v1","port":8123,"context":1024,"runtime":runtime,"listener_executable_sha256":runtime["sha256"],"version_receipt":version,"model_path":paths["weights"] if engine=="llama.cpp" else "model","template":paths["template"],"model_files":files,"operator":{"trusted_installed_runtime":True,"offline_egress_verified":True,"receipt_version":"fictional-v1"}}
    def rejects(self,c):self.assertRaises(o.Invalid,o.build,c,self.root)
    def test_llama(self):
        c=self.cfg();p=o.build(c,self.root);self.assertIn("--alias",p["argv"]);self.assertIn("--no-agent",p["argv"]);self.assertIn("127.0.0.1",p["argv"]);self.assertNotIn("--hf-repo",p["argv"]);self.assertFalse(p["policy"]["real_runtime_verified"])
    def test_vllm(self):
        p=o.build(self.cfg("vllm"),self.root);a=p["argv"];self.assertIn("--served-model-name",a);self.assertIn("--no-trust-remote-code",a);self.assertIn("safetensors",a);self.assertEqual(a[a.index("--generation-config")+1],"vllm");self.assertEqual(p["env_overrides"]["HF_HUB_OFFLINE"],"1")
    def test_invalid_alias(self):
        c=self.cfg();c["model_id"]="https://remote";self.rejects(c)
    def test_unknown_engine(self):
        c=self.cfg();c["engine"]="remote";self.rejects(c)
    def test_raw_argv_reject(self):
        c=self.cfg();c["extra_args"]=["--host","0.0.0.0"];self.rejects(c)
    def test_port(self):
        c=self.cfg();c["port"]=80;self.rejects(c)
    def test_unattested(self):
        c=self.cfg();c["operator"]["offline_egress_verified"]=False;self.rejects(c)
    def test_version(self):
        c=self.cfg();c["operator"]["receipt_version"]="other";self.rejects(c)
    def test_model_changed(self):
        c=self.cfg();(self.root/c["model_path"]).write_bytes(b"GGUFxxxx");self.rejects(c)
    def test_runtime_changed(self):
        c=self.cfg();(self.root/c["runtime"]["path"]).write_bytes(b"fake-other");self.rejects(c)
    def test_listener_mismatch(self):
        c=self.cfg();c["listener_executable_sha256"]="1"*64;self.rejects(c)
    def test_missing_template(self):
        c=self.cfg();c["model_files"].pop();self.rejects(c)
    def test_path_traversal(self):
        c=self.cfg();c["runtime"]["path"]="../llama-server";self.rejects(c)
    def test_symlink(self):
        c=self.cfg();p=self.root/c["runtime"]["path"];p.rename(p.with_name("target"));p.symlink_to(p.with_name("target"));self.rejects(c)
    def test_duplicate_path(self):
        c=self.cfg();c["model_files"].append(c["model_files"][0]);self.rejects(c)
    def test_vllm_unlisted_files(self):
        c=self.cfg("vllm");self.f("model/extra.json",b"{}");self.rejects(c)
    def test_vllm_python_file(self):
        c=self.cfg("vllm");c["model_files"].append({"role":"other",**self.f("model/custom.py",b"pass")});self.rejects(c)
    def test_vllm_auto_map(self):
        c=self.cfg("vllm");c["model_files"][1]={"role":"config",**self.f("model/config.json",b'{"auto_map":{"AutoModel":"custom"}}')};self.rejects(c)
    def test_structured_envelopes(self):
        a=o.request("llama.cpp","fixture",True);b=o.request("vllm","fixture",True)
        self.assertEqual(a["response_format"]["schema"],b["response_format"]["json_schema"]["schema"]);self.assertNotEqual(a["response_format"]["type"],b["response_format"]["type"])
        self.assertNotIn("response_format",o.request("vllm","fixture",False))
    def response(self):
        return {"model":"fixture","choices":[{"index":0,"finish_reason":"stop","message":{"role":"assistant","content":'{"status":"ready","evidence_ids":["E1"]}'}}],"usage":{"prompt_tokens":20,"completion_tokens":10,"total_tokens":30}}
    def test_response_valid(self):self.assertTrue(o.response_check(self.response(),"fixture")["protocol_valid"])
    def test_truncation(self):
        r=self.response();r["choices"][0]["finish_reason"]="length";self.assertRaises(o.Invalid,o.response_check,r,"fixture")
    def test_fabricated_ids(self):
        r=self.response();r["choices"][0]["message"]["content"]='{"status":"ready","evidence_ids":["E2"]}';self.assertRaises(o.Invalid,o.response_check,r,"fixture")
    def test_duplicate_json(self):
        r=self.response();r["choices"][0]["message"]["content"]='{"status":"ready","status":"abstain","evidence_ids":[]}';self.assertRaises(o.Invalid,o.response_check,r,"fixture")
    def test_tool_calls(self):
        r=self.response();r["choices"][0]["message"]["tool_calls"]=[{}];self.assertRaises(o.Invalid,o.response_check,r,"fixture")
    def test_bad_usage(self):
        r=self.response();r["usage"]["total_tokens"]=31;self.assertRaises(o.Invalid,o.response_check,r,"fixture")
    def test_wrong_model(self):
        r=self.response();r["model"]="other";self.assertRaises(o.Invalid,o.response_check,r,"fixture")
    def test_abstention(self):
        r=self.response();r["choices"][0]["message"]["content"]='{"status":"abstain","evidence_ids":[]}';self.assertTrue(o.response_check(r,"fixture")["protocol_valid"])
if __name__=="__main__":unittest.main()
