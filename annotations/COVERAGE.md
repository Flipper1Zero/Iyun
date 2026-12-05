# Shakla v'Tarya coverage

Every daf of the Babylonian Talmud (37 tractates, 5,349 dapim) has a draft of word ranges. Each range has one of six argument roles and a short explanation in our own words.

| Status   | Dapim |
| -------- | ----: |
| Draft    | 5,349 |
| Reviewed |     0 |
| Missing  |     0 |

All of these are machine-assisted drafts. No person has checked them yet, and a draft stays a draft until a named reviewer signs it off with `npm run annotations:signoff`. Expect wrong role labels and loose explanations, especially in long back-and-forth passages.

To see current counts, run `npm run annotations:worklist -- --all=1`. To check hashes, range validity and word coverage, run `npm run verify:annotations`.

## Quality review progress

The December 3, 2026 spot check sampled 100 distinct daf and read two passages on each. It found role-boundary and explanation errors despite a clean structural validation. A follow-up pass corrected specific errors on 14 daf: Berakhot 2a–2b, 3a, and 5b; Bava Kamma 52a; Bava Metzia 12b and 39a; Chagigah 23a; Chullin 36b and 66b; Kiddushin 54b; Moed Katan 26b; Niddah 73a; and Sanhedrin 41b. Berakhot 2a–5b received a range-by-range screen of labels and Hebrew excerpts; the other corrections were targeted.

The next range-by-range screen reached Berakhot 11b and corrected 7a, 7b, 8a, 9b, 10a, and 11a. A separate word-by-word check of the Hebrew ranges and licensed English reached Berakhot 54b. It corrected the opening counterreading on 2b, three roles on 3b, the new-topic boundary on 4a, and further role, boundary, and explanation errors on 5a–46b. On 30a–32b it corrected the travel-prayer distance, reversed speakers in two tefillin stories, Moses’ prayer, and several question and answer boundaries. On 34b it rebuilt the bowing discussion and the next mishnah’s boundaries. On 36b it realigned the orla and food-blessing discussion. The full reading of 33a, 35b, 38a, 39b, 40a, 41a, 41b, 42a, 43a, 45a, 45b, 46a, 47a, 47b, 48a, and 48b found no substantiated change. On 49a the full reading separated Levi’s two challenges from their replies, Rav Hisda’s exchange with R. Zeira, and the follow-up questions about omitted Shabbat and festival additions. On 49b it separated Rav Nahman’s reason for restarting Grace from the challenge and reply, and corrected the description of R. Yishmael’s synagogue invitation. On 50a it corrected the description of Rava’s objection to Rafram and moved the opening words of Rava’s next statement out of Rav Hisda’s range. On 50b it separated Mar Zutra’s action from Rav Ashi’s challenge and removed an unsupported description of the caryota drink. On 51a it corrected Rav Hisda’s garlic comparison and the description of the cup’s crowning. On 51b it separated Ulla’s visit, Rav Nahman’s request, and Ulla’s reply, and tightened the unfinished Divine Voice explanation. On 52a it corrected which liquid receives impurity in each school’s washing order. On 52b it separated two questions from their answers and completed the account of vessel impurity. On 52b it also clarified the question about gentile spices. The full reading of 53a found no substantiated change. On 53b it corrected the coin test for the flame, explained why a listener can answer amen without discharging Grace, and named the children’s haftarah blessing. The full reading of 54a found no substantiated change. The full reading of 54b found no substantiated change. Continue the word-by-word check at Berakhot 55a.

These records remain drafts, and none of this work is an editorial sign-off. Hash and coverage validation cannot establish that argument roles or explanations are correct.
