"""Metadata-only licensing intake. No network, no raw archive extraction, no scope activation."""
from pathlib import Path
import json, hashlib, re, zipfile, collections, urllib.parse, argparse
CAT='https://www.sefaria.org/digitized-by-sefaria'
EXPORT='https://github.com/Sefaria/Sefaria-Export/blob/master/LICENSE.md'
HELP='https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information'
FAQ='https://developers.sefaria.org/docs/general-faq'
GUG='https://voices.sefaria.org/sheets/367544'
GUG_EX='https://www.sefaria.org/Jerusalem_Talmud_Berakhot?tab=versions'
ALPERT_EX='https://www.sefaria.org/Bartenura_on_Mishnah_Berakhot.5.1.1?lang=bi&with=About'
CC0='https://creativecommons.org/publicdomain/zero/1.0/'
# Exact catalog matches transcribed as bibliographic facts, not source text.
ROMM='Mishnah, ed. Romm, Vilna 1913'
PIOTR='Piotrków, 1898-1900'
VILNA1883='Talmud Bavli, Vilna 1883 ed.'
ROMM_TITLES='Arakhin|Avodah Zarah|Bava Batra|Bava Kamma|Bava Metzia|Beitzah|Bekhorot|Berakhot|Bikkurim|Chagigah|Challah|Chullin|Demai|Eduyot|Eruvin|Gittin|Horayot|Kelim|Keritot|Ketubot|Kiddushin|Kilayim|Kinnim|Maaser Sheni|Maasrot|Makhshirin|Makkot|Megillah|Meilah|Menachot|Middot|Mikvaot|Moed Katan|Nazir|Nedarim|Negaim|Niddah|Oholot|Oktzin|Orlah|Parah|Peah|Pesachim|Rosh Hashanah|Sanhedrin|Shabbat|Shekalim|Sheviit|Shevuot|Sotah|Sukkah|Taanit|Tahorot|Tamid|Temurah|Terumot|Tevul Yom|Yadayim|Yevamot|Yoma|Zavim|Zevachim'
RADO='Berakhot|Challah|Kilayim|Maasrot|Peah|Shekalim|Terumot'
YAFEM='Berakhot|Bikkurim|Challah|Demai|Kilayim|Maaser Sheni|Maasrot|Orlah|Peah|Shekalim|Terumot'
EXACT={f'Melekhet Shelomoh on Mishnah {t}':ROMM for t in ROMM_TITLES.split('|')}
EXACT['Melekhet Shelomoh on Pirkei Avot']=ROMM
EXACT.update({f'Haggahot RaDO on Jerusalem Talmud {t}':PIOTR for t in RADO.split('|')})
EXACT.update({f'Haggahot YaFeM on Jerusalem Talmud {t}':PIOTR for t in YAFEM.split('|')})
EXACT.update({
 'Gra on Pirkei Avot':'Pirkei Avot with commentary of the Vilna Gaon, Vilna 1836',
 "Gra's Nuschah on Tractate Semachot":VILNA1883,
 "Haggahot R' Yeshaya Berlin on Tractate Semachot":VILNA1883,
 'Haggahot on Tractate Kutim':VILNA1883,
 'Haggahot Chadashot on Sefer Mitzvot Katan':'Sefer Mitzvot Katan, Kopys, 1820',
 'Haggahot Rabbeinu Peretz on Sefer Mitzvot Katan':'Sefer Mitzvot Katan, Kopys, 1820',
 'Chelkat Mechokek on Job':'Chelkat Mechokek, Warsaw 1876',
 'Chokhmat Shlomo on Shulchan Arukh, Choshen Mishpat':'Shulhan Arukh, Hoshen ha-Mishpat; Lemberg, 1898',
 'Malbim on Exodus':'Mikraei Kodesh, Vilna, 1891',
 'Malbim on Numbers':'Mikraei Kodesh, Vilna, 1891',
 'Footnotes on Teshuvot haRashba Meyuchas LehaRamban':'Warsaw 1883',
})
BASE_TITLES={('Epistle of Rav Sherira Gaon','Seder HaChachamim. Oxford, 1888','hebrew'),('Havot Yair','Chavot Yair, Lemberg, 1896','hebrew')}
GUG_EN='The Jerusalem Talmud, translation and commentary by Heinrich W. Guggenheimer. Berlin, De Gruyter, 1999-2015'
GUG_HE='The Jerusalem Talmud, edition by Heinrich W. Guggenheimer. Berlin, De Gruyter, 1999-2015'
ALPERT='Bartenura on Mishnah, trans. by Rabbi Robert Alpert, 2020'
def sha(b): return hashlib.sha256(b).hexdigest()
def key(r):return (r['title'],r['edition'],r['side'])
def good_pin(r):
 h=r.get('sha256'); n=r.get('bytes'); s=r.get('segments'); url=urllib.parse.urlparse(r.get('sourceURL',''))
 return bool(isinstance(h,str) and re.fullmatch('[a-f0-9]{64}',h) and r.get('packet')==h+'.json' and type(n)is int and n>0 and type(s)is int and s>0 and url.scheme=='https' and url.netloc=='storage.googleapis.com' and url.path.startswith('/sefaria-export/json/'))
def classification(r):
 t,e,l=key(r); lic=r.get('license'); src=r.get('sourceOrigin','')
 if r.get('status')!='staged_unapproved':return None,'status_'+str(r.get('status'))
 if r.get('originDiscrepancy') is not False:return None,'origin_discrepancy_or_unknown'
 if r.get('authorizedForBenchmark') is not False:return None,'unexpected_existing_authorization'
 if lic!=r.get('licenseHint'):return None,'license_metadata_disagreement'
 if not good_pin(r):return None,'invalid_staged_pin'
 if l=='hebrew' and lic=='Public Domain' and EXACT.get(t)==e:
  return 'exact_historical_catalog',None
 if l=='english' and lic=='CC0' and e=='Sefaria Community Translation' and src.rstrip('/')=='https://www.sefaria.org':
  return 'community_CC0_exact_staged_version',None
 if t.startswith('Jerusalem Talmud ') and e==GUG_EN and l=='english' and lic=='CC-BY' and src=='https://www.nli.org.il/he/books/NNL_ALEPH001901012/NLI':
  return 'Guggenheimer_English_CC_BY_publisher_partnership',None
 # Current Berakhot public listing omits license on the Hebrew edition. Keep it held.
 if e==GUG_HE and l=='hebrew':return None,'Guggenheimer_Hebrew_license_separate_current_listing_not_confirmed'
 if t.startswith('Bartenura on Mishnah ') and e==ALPERT and l=='english' and lic=='CC-BY' and src.rstrip('/').replace('http://','').replace('https://','')=='sefaria.org':
  return 'Alpert_CC_BY_staged_version_family',None
 if lic=='Public Domain' or lic=='PD':return None,'PD_edition_specific_evidence_not_yet_matched'
 if lic in ('CC0','CC-BY'):return None,'per_version_or_license_revision_evidence_not_yet_matched'
 if lic=='CC-BY-SA':return None,'ShareAlike_obligation_not_evaluated'
 return None,'unsupported_or_unclear_license'
def build(m,prior):
 prev={key({'title':r['title'],'edition':r['edition'],'side':'hebrew'}) for r in prior['sources']}|BASE_TITLES
 seen=collections.Counter(key(r) for r in m['entries'])
 results=[];exclude=[]
 for r in m['entries']:
  k=key(r)
  if k in prev:
   exclude.append({'title':r['title'],'edition':r['edition'],'side':r['side'],'reason':'already_existing_scope'});continue
  c,reason=classification(r)
  if seen[k]!=1:c,reason=None,'nonunique_exact_edition'
  if c is None:
   exclude.append({'title':r['title'],'edition':r['edition'],'side':r['side'],'reason':reason})
   continue
  evidence={'exact_historical_catalog':[CAT,EXPORT,HELP],'community_CC0_exact_staged_version':[FAQ,EXPORT,HELP,CC0],'Guggenheimer_English_CC_BY_publisher_partnership':[GUG,GUG_EX,EXPORT,HELP],'Alpert_CC_BY_staged_version_family':[ALPERT_EX,EXPORT,HELP]}[c]
  row={k:r[k] for k in ('title','edition','side','genre','license','sourceURL','sourceOrigin','sha256','bytes','segments','packet')}
  row.update({'evidenceClass':c,'publisherEvidence':evidence,'sha256Origin':'historical manifest only; no current byte verification','currentByteVerified':False,'localInferenceAllowed':False,'ownerScopeCandidateOnly':True,'goldApproved':False,'rankable':False,'trainingAllowed':False,'publicationAllowed':False,'remoteTransferAllowed':False,'licenseVersionExactURLNotConfirmed':r['license']=='CC-BY','attributionRequiredOnFutureReuse':r['license']=='CC-BY'})
  if c.startswith('Guggenheimer'):row['attributionCandidate']='Heinrich W. Guggenheimer, translator/commentator, De Gruyter, 1999–2015; exact title and source locator; CC-BY (revision pending confirmation).'
  if c.startswith('Alpert'):row['attributionCandidate']='Ovadiah Bartenura; Rabbi Robert Alpert, translator, 2020; Sefaria; exact title and source locator; CC-BY (revision pending confirmation).'
  results.append(row)
 assert len(results)==len({key(r) for r in results}) and len(results)+len(exclude)==len(m['entries'])
 return {'status':'metadata-only queue; NO new cleared local editions','scopeVersion':'2027-01-01-rights-intake-v1','sourceStopReason':m['stopReason'],'existingExactEditionCount':len(prev),'newCleared':0,'newCandidates':len(results),'candidateHistoricalSegments':sum(r['segments'] for r in results),'candidateHistoricalBytes':sum(r['bytes'] for r in results),'byEvidenceClass':dict(collections.Counter(r['evidenceClass'] for r in results)),'byGenre':dict(collections.Counter(r['genre'] for r in results)),'bySide':dict(collections.Counter(r['side'] for r in results)),'exclusionCounts':dict(collections.Counter(r['reason'] for r in exclude)),'candidates':results,'excluded':exclude}
def verify_individual(r,p):
 """Check only a single already-authorized narrowly provided input. Does not activate permission."""
 p=Path(p)
 if p.is_symlink() or not p.is_file():raise ValueError('not an individual regular input')
 if p.name!=r['packet'] or p.stat().st_size!=r['bytes']:raise ValueError('filename or bytes mismatch')
 b=p.read_bytes()
 if sha(b)!=r['sha256']:raise ValueError('sha mismatch')
 j=json.loads(b)
 expected=(r['title'],r['edition'],{'hebrew':'he','english':'en'}[r['side']],r['license'],r['sourceOrigin'])
 got=(j.get('title'),j.get('versionTitle'),j.get('language'),j.get('license'),j.get('versionSource'))
 if got!=expected:raise ValueError('identity mismatch')
 def leaves(x):
  if isinstance(x,str):return int(bool(x.strip()))
  if type(x)is list:return sum(leaves(t) for t in x)
  raise ValueError('unsupported text leaf')
 if leaves(j['text'])!=r['segments']:raise ValueError('segment count mismatch')
 return {'title':r['title'],'edition':r['edition'],'sha256':r['sha256'],'byteVerified':True,'localInferenceAllowed':False,'scopeActivationRequired':True}
def main():
 p=argparse.ArgumentParser();p.add_argument('manifest_zip',type=Path);p.add_argument('prior_zip',type=Path);p.add_argument('output',type=Path)
 a=p.parse_args()
 with zipfile.ZipFile(a.manifest_zip) as z: b=z.read('iyunbench-v9/reports/full-library-private-manifest.json')
 with zipfile.ZipFile(a.prior_zip) as z: c=z.read('catalog-source-scope-report.json')
 out=build(json.loads(b),json.loads(c));out['inputMetadataSHA256']=sha(b);out['priorScopeMetadataSHA256']=sha(c)
 a.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps({k:v for k,v in out.items() if k not in ('candidates','excluded')},indent=2))
if __name__=='__main__':main()
