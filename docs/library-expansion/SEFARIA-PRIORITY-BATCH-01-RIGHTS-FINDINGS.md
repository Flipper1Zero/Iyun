# Sefaria priority batch — edition rights audit (2026-12-29)

## Scope

- Source: Sefaria-Export `books.json` pinned at `b271cadec2cb978599a7742a7626eefc37a41cfa` (generated 2026-12-02).
- 50 curated priority works checked; 340 exact Hebrew/English version JSON headers fetched; zero metadata-fetch errors.
- Version classes: 131 open (PD/CC0/CC-BY/CC-BY-SA), 7 CC-BY-NC, 202 unknown/restricted.
- 37 works have at least one sampled open Hebrew edition and at least one sampled open English edition.
- 13 works have an indexed Hebrew version but no sampled open Hebrew license; all 13 have at least one sampled open English version.

## Hebrew rights holds / English-only candidates

| Work | Hebrew status | Open English edition |
|---|---|---|
| Likkutei Torah | No sampled open Hebrew version | Sefaria Community Translation |
| Likutei Halakhot | No sampled open Hebrew version | Sefaria Community Translation |
| Likutei Tefilot | No sampled open Hebrew version | Sefaria Community Translation |
| Meiri on Avodah Zarah | No sampled open Hebrew version | Sefaria Community Translation |
| Meiri on Bava Kamma | No sampled open Hebrew version | Sefaria Community Translation |
| Meiri on Bava Metzia | No sampled open Hebrew version | Sefaria Community Translation |
| Meiri on Berakhot | No sampled open Hebrew version | Sefaria Community Translation |
| Meiri on Shabbat | No sampled open Hebrew version | Sefaria Community Translation |
| Shemirat HaLashon | No sampled open Hebrew version | Sefaria Community Translation; Silverstein translation |
| Sulam on Zohar | No sampled open Hebrew version | Sefaria Community Translation |
| Torah Ohr | No sampled open Hebrew version | Sefaria Community Translation |
| Tze'enah Ure'enah | No sampled open Hebrew version | 2017 Faierstein English translation (CC BY metadata) |
| Zohar | No sampled open Hebrew version | Sefaria Community Translation |

These are **English-only acquisition candidates**, not approved imports: full text completeness, attribution and edition provenance still need review. Their Hebrew editions remain withheld until a specific rights-cleared version is found.

## Bilingual priority works

The other 37 works in the curated batch have at least one sampled open Hebrew and English version. Particularly useful candidates include:

- Bavli Rishonim: Ran on Nedarim and Chiddushei Ramban on Berakhot, Bava Metzia and Avodah Zarah.
- Halacha: Beit Yosef, Darkhei Moshe, Bach, Magen Avraham, Kaf HaChayim, Ketzot HaChoshen, Shach and Taz.
- Musar and Machshava: Chafetz Chaim, Duties of the Heart, Guide for the Perplexed, Yesod VeShoresh HaAvodah and Shenei Luchot HaBerit.
- Chassidus and Kabbalah: Noam Elimelekh, Kedushat Levi, Sefat Emet, Etz Chaim, Pri Etz Chaim and Zohar Chadash.
- Midrash and Tanakh commentary: Pirkei DeRabbi Eliezer, Otzar Midrashim, Tanna DeBei Eliyahu Zuta, Chizkuni, Abarbanel and Targum Jonathan.

## Rights interpretation

- “Open” means the sampled version metadata classified as Public Domain, CC0, CC BY or CC BY-SA. Attribution and ShareAlike obligations still apply.
- The seven CC BY-NC versions are not included in the open count. Iyun's current `allow-nc` build policy does not replace edition-specific legal review.
- Unknown metadata is a hard hold, not presumed permission. A title is not cleared merely because a different language or edition is open.
- This audit checks metadata headers only. It does not prove text completeness, edition fidelity, chapter coverage or Hebrew/English alignment.
- Modern editorial additions and translations require their own rights review even where the underlying author's work is public domain.

The full 340-version audit and per-title summary are generated as CI artifacts; the audit is reproducible from the pinned source index.
