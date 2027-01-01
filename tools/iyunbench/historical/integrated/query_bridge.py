"""Conservative original English/transliteration -> Hebrew search hints.
These are search alternatives, not translations or a Torah lexicon. No answer,
target title, reference, source passage or rubric is accepted by the query planner.
This is a development diagnostic, not a blind holdout.
"""
import re
# Generic domain vocabulary, not extracted from gold/source passages.
GLOSSARY={
 'shema':'שמע','nighttime':'ערבית לילה','morning':'שחרית בוקר','evening':'ערב ערבית',
 'deadline':'זמן','deadlines':'זמן','time':'זמן','midnight':'חצות','dawn':'השחר',
 'gemara':'גמרא','mishnah':'משנה','mishna':'משנה','baraita':'ברייתא','beraita':'ברייתא',
 'talmud':'תלמוד','yerushalmi':'ירושלמי','bavli':'בבלי','rashi':'רשי','tosafos':'תוספות',
 'tosafot':'תוספות','rabbi':'רבי','rav':'רב','abbaye':'אביי','abaye':'אביי','rava':'רבא',
 'hillel':'הלל','shammai':'שמאי','ibn ezra':'אבן עזרא','bartenura':'ברטנורא',
 'rambam':'רמבם','ramban':'רמבן','moshe':'משה','moses':'משה','david':'דוד',
 'sinai':'סיני','torah':'תורה','mitzvah':'מצוה','mitzvot':'מצות','commandment':'מצוה',
 'commandments':'מצות','shabbat':'שבת','sabbath':'שבת','festival':'חג','festivals':'חגים',
 'pesach':'פסח','passover':'פסח','sukkah':'סוכה','lulav':'לולב','purim':'פורים','megillah':'מגילה',
 'prayer':'תפלה','blessing':'ברכה','blessings':'ברכות','bread':'לחם פת','wine':'יין',
 'water':'מים','food':'אוכל','eating':'אכילה','drinking':'שתייה','fast':'תענית',
 'impurity':'טומאה','purity':'טהרה','impure':'טמא','pure':'טהור','vessel':'כלי',
 'vessels':'כלים','mikveh':'מקוה','immersion':'טבילה','blood':'דם','sacrifice':'קרבן',
 'offerings':'קרבנות','altar':'מזבח','temple':'מקדש','priest':'כהן','priests':'כהנים',
 'firstborn':'בכור','nazirite':'נזיר','nazir':'נזיר','vow':'נדר','vows':'נדרים',
 'oath':'שבועה','marriage':'קידושין נישואין','divorce':'גט גירושין','husband':'בעל',
 'wife':'אשה','woman':'אשה','women':'נשים','man':'איש','father':'אב','mother':'אם',
 'son':'בן','daughter':'בת','inheritance':'ירושה','ownership':'בעלות','slave':'עבד',
 'servant':'עבד','master':'אדון','property':'נכסים','money':'ממון','damages':'נזק',
 'theft':'גניבה','robbery':'גזלה','lost':'אבדה','witness':'עד','witnesses':'עדים',
 'judges':'דיינים','judge':'דיין','court':'בית דין','testimony':'עדות',
 'prohibited':'אסור','prohibition':'איסור','permitted':'מותר','permission':'היתר',
 'liable':'חייב','liability':'חיוב','exempt':'פטור','exemption':'פטור','intent':'כוונה',
 'intention':'כוונה','intentional':'מזיד','unintentional':'שוגג','doubt':'ספק',
 'species':'מין','mixture':'תערובת','diverse kinds':'כלאים','field':'שדה','plant':'צמח',
 'fruit':'פרי','grain':'תבואה','tree':'אילן','animal':'בהמה','animals':'בהמות',
 'tithe':'מעשר','tithes':'מעשרות','sabbatical':'שביעית','charity':'צדקה','poor':'עני',
 'rebuke':'תוכחה','hate':'שנאה','love':'אהבה','neighbor':'רעך','king':'מלך',
 'prophet':'נביא','prophecy':'נבואה','creation':'בריאה','heaven':'שמים','earth':'ארץ',
 'soul':'נשמה נפש','wisdom':'חכמה','understanding':'בינה','knowledge':'דעת','sefirot':'ספירות',
 'analogy':'משל','parable':'משל','palace':'ארמון','light':'אור','concealment':'הסתר',
 'halakha':'הלכה','halacha':'הלכה','midrash':'מדרש','aggadah':'אגדה','peshat':'פשט',
 'commentary':'פירוש','opinion':'דעה','disagreement':'מחלוקת','objection':'קושיה','proof':'ראיה',
 'exception':'חוץ','condition':'תנאי','interpretation':'פירוש','citation':'אמר',
 'translation':'תרגום','verse':'פסוק','scripture':'כתוב','written':'כתוב','oral':'פה'
}
PHRASES=sorted((k for k in GLOSSARY if ' ' in k),key=lambda k:(-len(k.split()),k))
def hints(question):
    if type(question) is not str or not question.strip() or len(question)>3000:raise ValueError('bad question')
    words=re.findall(r'[a-z]+',question.casefold());phrase=' '.join(words);matches=[]
    for k in PHRASES:
        if re.search(r'(?<![a-z])'+re.escape(k)+r'(?![a-z])',phrase):matches.extend(GLOSSARY[k].split())
    for w in words:
        if w in GLOSSARY:matches.extend(GLOSSARY[w].split())
        elif w.endswith('s') and w[:-1] in GLOSSARY:matches.extend(GLOSSARY[w[:-1]].split())
    return ' '.join(list(dict.fromkeys(matches))[:18])
def rrf(lists,k=10):
    if type(k) is not int or not 1<=k<=50:raise ValueError('bad limit')
    scored={};rows={}
    for ranked in lists:
        seen=set()
        for rank,r in enumerate(ranked,1):
            key=(r['fileSHA256'],r['segmentSHA256'],tuple(r['rawCoords']))
            if key in seen:raise ValueError('duplicate candidate')
            seen.add(key);rows[key]=r;scored[key]=scored.get(key,0)+1/(60+rank)
    return [rows[key] for key in sorted(scored,key=lambda key:(-scored[key],key))[:k]]
