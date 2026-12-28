# Learning to find north and the Qibla from the anwāʾ sky

The learner follows one journey, in any of 27 cities north of the equator (IMP-029). Watch the sky turn. Learn two bright northern helpers and one straight guide from each to al-Jady. Turn al-Jady into True North, with bright backups for a learner who cannot see the north. Then face the Qibla. The six phases keep the five report skills (KC-01 to KC-05). The figure lines stay unmodified. This is a review-preview curriculum pending Arabic, cultural and educational review.

## How the phases are divided

Each phase teaches one new idea, in the order a learner needs it outdoors. It starts with a short worked example (the walkthrough, paced by the learner one step at a time) before an assessment on another night. Support fades as BKT mastery rises (lines with names, then lines only, then none). Phase 6 mixes both helpers in an unfamiliar sky, so the learner must first decide which helper is up. This follows the segmenting and worked-example principles: user-paced steps for new, complex material, and worked examples whose support fades toward independent problem solving. It also follows research on retrieval across varied examples for transfer. [Mayer, segmenting principle](https://www.cambridge.org/core/books/multimedia-learning/segmenting-principle/37240877DDA0362355ADB39936027982) · [Renkl, worked-examples principle](https://www.cambridge.org/core/books/cambridge-handbook-of-multimedia-learning/workedout-examples-principle-in-multimedia-learning/5A8A07C14A2911C49982D19950EF5307) · [Plummer, Wasko and Slagle](https://pure.psu.edu/en/publications/children-learning-to-explain-daily-celestial-motion-understanding/) · [Butler and colleagues](https://pubmed.ncbi.nlm.nih.gov/29265856/)

| Phase | Walkthrough, one idea per screen | Assessment |
| --- | --- | --- |
| 1. The turning sky | Stars rise in the east. They set in the west. The whole sky turns together (globe). One star hardly moves. How high al-Jady stands in this city, and which helper is up. | None. The phase ends with the next phase. |
| 2. Banāt Naʿsh | The seven stars, the box closed and lit. The two front stars, ringed. The guide on a still sky. The figure **turning around al-Jady**. Al-Jady. | Point to Banāt Naʿsh (KC-01), then al-Jady (KC-03). |
| 3. Dhāt al-Kursī | The five-star zigzag. The guide. The zigzag **turning**. The two helpers take turns on opposite sides of al-Jady. Al-Jady. | Point to the zigzag (KC-02), then al-Jady (KC-03). |
| 4. True North | Al-Jady. Straight down to the horizon. The other three directions, from one stretched arm to the other. **If the north is hidden:** al-Naẓm in al-Jawzāʾ, al-Naẓm low in the east, al-Naẓm low in the west, the cross of al-Shamārīkh, Suhayl under al-Shiʿrā. | Face True North (KC-04) from a random starting direction. |
| 5. The Qibla | True North. Which side it is on (two arms). Divide the space in half. The Qibla in words, with a hand check. Where al-Jady stands while facing it. | True North (KC-04), then the Qibla (KC-05). |
| 6. The whole way | A short review of whichever helper is up, or straight to the assessment. | Identify the helper that is up, reach al-Jady, face north, then the Qibla. |

## Teaching in words a person can use outdoors (IMP-030)

Nobody can turn 67 degrees by eye, or see a star move while reading. The lesson text therefore has no degree number, and a test checks every city for that.

- **Directions are halved.** From north, a quarter turn or a stretched arm gives the two sides the Qibla lies between. Half of that space is a named point (north-west). The Qibla is then "halfway between west and north-west". `apps/api/src/lesson/plain-words.ts` writes this for any bearing.
- **No heights by hand.** "Two fingers above the horizon" depends on the reader's hand, on where they stand and on what hides their horizon. Heights are now a share of the way from the horizon to the point overhead ("low, just above the horizon", "about a third of the way up the sky") and name the city. Sizes inside the sky compare one figure with another ("about half as long as Banat Na'sh", "five more gaps like the one between them"), which is the same for everyone (IMP-032).
- **East or west without waiting.** Al-Naẓm rises due east and sets due west ([EarthSky](https://earthsky.org/tonight/orions-belt-and-the-celestial-bridge/)), but a still sky does not show which one it is doing. The orange star of al-Jawzāʾ is always on the north side of the row and the blue-white star on the south side. Orange to the left of the row means east. Orange to the right of it, or above it, means west. The server writes the side from the city's own sky, and a test checks all 27 cities.
- **Each backup is shown at the hour it describes.** The sky is turned to that hour and held (`startTurnRadians`), so al-Naẓm is low in the east, the cross stands upright and Suhayl is under al-Shiʿrā on every night. At that moment Suhayl is within about 6° of due south for every listed city where it rises clear of the horizon.
- **Straight below a low star is not always exactly east.** It is at Pekan, but further north the point drifts south, by about 5° at Riyadh. The text says to which side for the chosen city, so the words always match the East and West marks on the horizon.
- **What is true where.** A sentence that depends on the city names the city: how high al-Jady stands, where a figure rises and sets and for how long it is up, whether stars climb straight or at a slant, and the Qibla. A sentence that is true everywhere says so. The cross is offered only from cities south of about Makkah, and Suhayl only from cities south of about Amman, and the text says this (IMP-031).
- **Which way the stars go.** Facing north, the stars above al-Jady move left, to the west, and the stars below it move right, back to the east. Both belong to one turn, and Phase 1 says so before the learner sees it.
- **The right cross.** Two very bright stars stand beside the Southern Cross. The larger, fainter cross nearby does not have them ([EarthSky](https://earthsky.org/favorite-star-patterns/the-southern-cross-signpost-of-southern-skies/), [Te Ara](https://teara.govt.nz/en/diagram/7486/navigating-by-the-southern-cross)).
- **The ground is see-through while teaching**, with the stars under it dimmed, so a figure that is partly below the horizon is still whole. It is solid during a question, as outdoors.
- **The taught figure is lit** and carries its name above its highest star. Stars that a sentence names are ringed with the same words. Guide lines have no marks across them.

A phase shown for a live sky needs its stars up. When they are not, the lesson says so, gives the next good time, and uses a random night instead.

### Phase rings

Each phase has a ring around its number with **one segment per skill its assessment scores** (Phase 6, IMP-032: it picks the helper the learner has not mastered yet), clockwise from the top in the order of the skill names listed under the phase (the validator requires the ring skills to be exactly the skills of the phase's route steps): Phase 2 has Find Banāt Naʿsh and Find al-Jady, Phase 3 Find Dhāt al-Kursī and Find al-Jady, Phase 4 Face True North, Phase 5 Face True North and Face the Qibla, Phase 6 all five. Phase 1, which has no assessment, has one segment that is finished once the walkthrough has been watched to the end.

| Segment | Meaning | Drawn as |
| --- | --- | --- |
| Not yet | No correct answer for the skill yet | thin dashed grey |
| Finished | At least one correct answer for the skill in an assessment | solid green |
| Mastered | The server's BKT mastery is at or above the configured threshold (0.85) **and** the newest first try given without help was correct (IMP-032) | thicker solid gold |

The circle itself fills green with a small tick when the phase is finished, and gold when every skill in it is mastered. On a desktop the column collapses, by the button at its bottom, to the circles alone. A mastered skill can fall back to finished after wrong answers, as BKT mastery falls. The rings show no percentages. Status is given by colour and by stroke together, each segment names its skill and status in a tooltip, and the phase button's accessible name lists every skill with its status (WCAG [1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) and [1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast)). A legend sits under the list. The design follows the per-skill mastery icons of [Khan Academy](https://support.khanacademy.org/hc/en-us/articles/115002552631), reduced to three states.

The mastered decision comes from the server (`mastered` in `/api/v2/progress` and in each answer's trace). The rings follow each answer at once, and reload from the stored progress of a signed-in account; without accounts they last until the page is reloaded.

### Mastering a skill needs an answer without help (IMP-032)

Practising with the lines drawn can raise the BKT estimate above the threshold, so the estimate alone does not show that a learner can manage without them. Two rules in `packages/tutoring-core/src/learner-model.ts` close that gap. The BKT values are unchanged.

- **The next question comes without help.** After a correct first try, the next question on that skill in a phase lesson is issued without lines, names or hints. After a miss, the ordinary support policy decides again, so help returns.
- **Mastered means passed without help.** The threshold must be met and the newest first try without help must be correct. A second try does not count. One slip right after a pass is forgiven while the estimate stays above the threshold; a second miss, or a fall below it, takes the state back to Finished (IMP-033).

### What an answer changes (IMP-033)

| Case | Effect |
| --- | --- |
| First try at a question | Updates the skill that was asked, whichever phase asks it |
| Another try at the same question | Recorded, but changes nothing: the learner has just been told, or shown, the answer |
| A miss on a lesson's first question that builds on an earlier skill (True North starts from al-Jady) | Also lowers the earlier skill, more when the asked skill was strong. The end of the lesson says so |
| The same question answered without help | Also raises the earlier skill |
| The same question with full help | Says nothing about the earlier skill, because the lines lead there |
| A later step of the same lesson | Changes only its own skill: the lesson has just shown where it starts |

This is spread over the path, so no phase becomes a long test:

| Skill | First asked, usually with help | Asked without help |
| --- | --- | --- |
| Find Banāt Naʿsh | Phase 2 | second round of Phase 2, quick review in Phases 4 and 5, Phase 6 |
| Find Dhāt al-Kursī | Phase 3 | second round of Phase 3, quick review in Phases 4 and 5, Phase 6 |
| Find al-Jady | Phase 2 | second round of Phase 2, Phases 3 and 6 |
| Face True North | Phase 4 | second round of Phase 4, Phases 5 and 6 |
| Face the Qibla | Phase 5 | second round of Phase 5, Phase 6 |

**Quick review (IMP-035).** Phases 4 and 5 ask for no figure of their own, so a round there opens with one question on a figure from Phase 2 or 3, on its own night. It comes without help after a correct first try and with lines after a miss, and it never holds the phase back. A learner who passes everything gets one review in each of the two phases, a different figure each time.

At the end of a round the main button is **Now without help** when every skill left, and any review due with it, comes without help on another night. Otherwise it is **Practise again**, with a list of what comes with and without help (IMP-034). **Go on to** the next phase stays beside it, so nobody is held back. When every skill is mastered the main button is the next phase.

### The Qibla question has four plain lines (IMP-033)

Outdoors the learner turns from north with an arm. On a screen that is hard to judge, so the question opens at True North in a wide view and four identical lines stand on the horizon at the four main directions, without letters or names. They stay when the question is asked without help. Only the star figures and the hint in words are removed.

## Learner experience in the full app

The Riyadh demo remains a separate static experience. For the full Pekan path, use `npm run preview:review` with the local MySQL database configured. Sign in to load the account’s history. Selecting a phase while signed out opens sign-in and continues to the selected example. The technical fixture retains developer controls.

**Progress has two meanings.** A check means the orientation was watched to the end or a phase assessment finished. The ring segments show the skills shared across phases. Completing a phase is independent of meeting each skill’s BKT threshold. Opening an example never updates mastery. Only assessment answers enter the existing observation and update policies.

**Choosing what to do next.** The path has one clear next step: the first phase not finished. At the end of a phase the main button is another round while a skill of that phase is not mastered, and the **following** phase is always one press away beside it (IMP-032). Once the phase is mastered the main button opens the following phase. Any phase can be opened from the path at any time. This follows the single path of [Duolingo](https://blog.duolingo.com/new-duolingo-home-screen-design/) and the unlocked lessons of [Brilliant](https://brilliant.org/help/using-brilliant/). Watching a lesson needs no account. Signing in is asked for at the first question, because progress is saved from there.

**Desktop and phone.** On a desktop the path is a column beside the sky, a plain numbered list with the state of each phase in words (Finished, Next, Not started, You are here). A row opens to its goal, skills and one button, and closes again. The whole column can be hidden (IMP-031). On a phone a bottom bar holds the next step, and a sheet opens the whole path, so the sky keeps the screen ([Nielsen Norman Group on bottom sheets](https://www.nngroup.com/articles/bottom-sheet/)). In a lesson the words stand beside the sky (desktop, phone on its side) or under it (phone upright), with one main button in the same place on every step.

| Moment | What the learner sees | Why |
| --- | --- | --- |
| Example | Sky beside the instructions, or above them on a phone. Replay recentres the example. | Keep the object visible while reading and give control over pacing. |
| Teaching | A demonstration with optional replay, pause and time comparison. Questions appear only during assessment. | Learners can watch without needing to answer. |
| Incorrect | Feedback about this task with a direction to look ("to the left and higher"), the same sky and a way back to the lesson | The learner can act on feedback before moving on. Returning to the lesson leaves the round. |
| Several misses | The answer is lit and named in the sky, and the learner still puts the circle on it | Seeing the worked answer helps the next attempt. The step is never recorded as correct by itself. |
| Correct | The view turns to show the whole figure, lit and named, or the whole line to al-Jady, or the Qibla line. A gold ring marks al-Jady when that single star was the question; a figure is lit as a whole, with no ring on one star. The circle may be on a star or on a line of the figure (IMP-032). | "Correct" is shown together with what was found (owner request 2026-12-27). |
| Ungraded | The submitted direction holds and is explicitly labelled ungraded | A measurement alone does not establish success. |
| Round end | One result per step, a distinction between first try and retry, and a separate server mastery decision when met | Choose the next phase, repeat practice or review the example. |
| Connection or concurrent change | An error or a reissued question. No local success assumption. | The server remains authoritative. |

**Moving between steps (IMP-031).** Under the same sky the camera makes one plain turn at an even speed, with a short soft start and stop and no zooming out on the way (`steady-pan.ts`). A step that shows another moment of the night, another map, or a view more than 100° away fades out and in instead. The sky itself is only ever seen turning westward (`sky-turn.ts`). Traces and the turning sky wait until the camera has arrived. Reduced motion cuts between views and begins turning examples paused.

### Design evidence and limits

- [PhET's implicit scaffolding framework](https://arxiv.org/abs/1306.6544) identifies cueing, feedback, affordances and constraints in interactive simulations. UFUQ uses one active task at a time and delays the accepted-star marker until success. The exact colour and layout are design choices.
- [The IES practice guide on organising instruction](https://ies.ed.gov/ncee/wwc/Docs/PracticeGuide/20072004.pdf) recommends alternating worked examples with problems and using retrieval. The example leads to independent action on a server-issued sky. A new attempt may repeat a sky.
- [Shute's formative feedback review](https://onlinelibrary.wiley.com/doi/10.1002/j.2333-8504.2007.tb02053.x) informs the use of task-specific guidance and another attempt. The retry result is distinguished from independent first-try evidence.
- [EEF's mastery learning evidence summary](https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/mastery-learning) describes varying time to reach learning outcomes and rates the evidence as limited. UFUQ does not use speed to establish mastery. A learner may spend time panning, reading Arabic or using a keyboard.
- [W3C guidance on obscured focus](https://www.w3.org/WAI/WCAG22/Techniques/failures/F110.html) motivates reserving scroll space around the controls. Browser checks do not establish accessibility equivalence.

The [Moodle completion guide](https://docs.moodle.org/502/en/course/report/progress/index) and [Khan Academy mastery design](https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery) informed the separate activity and skill displays. The camera design follows the use of completion in [Cesium](https://cesium.com/learn/cesiumjs-learn/cesiumjs-camera/) and the motion preferences in [MapLibre](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/) and [W3C guidance](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions). UFUQ keeps its own renderer. The exact movement timings and recommendation order are local design choices.

These are implementation hypotheses. A usability review should check whether a beginner can point out the accepted star, explain a retry, distinguish a correct answer from mastery and choose a next step unaided. Transfer to a real sky remains unevaluated.

## The guide lines

Every guide is one straight great circle drawn from bright stars of the figures in this sky culture. It is clipped at the horizon and never bent toward its target. The numbers below were checked on the Hipparcos rows with proper motion to 2026, and in the issued Pekan skies. Learner text states the method only.

| Guide | How it is drawn | Accuracy |
| --- | --- | --- |
| Banāt Naʿsh → al-Jady | From the fainter front bier star (Merak) through the brighter one (Dubhe), 5.3 gaps on, with no marks on it. | The line passes 1.9° from al-Jady. |
| Dhāt al-Kursī → al-Jady | The two outer strokes (β→α, ε→δ Cas) are extended until they meet, then one line runs from that point through the middle star (γ Cas) for five more of those gaps. | It ends 0.7° from al-Jady. No straight line through two zigzag stars passes within 5° of al-Jady, and the "middle star" line misses by 13.5°, so the strokes are needed. |
| Al-Naẓm → east or west | Straight down from the leading star of the row (Mintaka, 0.3° from the celestial equator), shown low in the east and low in the west. | Within 1.2–4.2° of due east or west on the Pekan nights. The step says which way to turn to face north. |
| Southern Cross of al-Shamārīkh → south | From the orange head star (γ Cru) through the bright foot star (α Cru), 4.5 bar lengths. It is taught with the cross upright. | Reaches the horizon within 1.4–7.6° of due south on the Pekan nights. Over a whole turn it stays within about 11° while α Cru is 8° or more up, but reaches about 24° just after rising or before setting, which is why the upright cross is taught. |

Al-Jady stands only 2.9–4.2° above the north horizon at Pekan. The text therefore says where the line ends, and that haze can hide the star itself.

## Turning figures and nightly paths

A still picture suggests that a figure always sits where it was shown. Learners commonly believe that stars keep their place, and they first need the idea of the horizon to understand the daily motion ([TASTE project, Bekaert and colleagues](https://arxiv.org/abs/2405.19741); [Merle and Dusseau](https://ife.ens-lyon.fr/publications/edition-electronique/didaskalia/INRP_RD009_9.pdf)). So wherever a figure's place matters, the sky turns:

- **Order.** Each helper's guide is first learnt on a still sky (one new idea at a time), then shown turning with its figure, so the learner sees that the same construction works at every hour the figure is up. Each Phase 4 backup is first a still picture at the hour it describes (IMP-030), then a step in which al-Naẓm, the cross or Suhayl moves once from its rising to its setting and stops (IMP-032).
- **The nightly path.** One bright star of the turning figure draws its path: a dotted circle around the pole that stays put while the star runs along it. Three fixed marks show **Rises here**, **Highest** and **Sets here**; the ground hides the part below the horizon, so the learner sees the figure disappear. The text gives the same facts from the scenario's own sky (`{pathStory}`), for example that at Pekan Banāt Naʿsh rises in the north-east, is highest due north, about a third of the way up the sky, and is up for about 13 hours.
- **Guides that turn.** A guide keeps its whole length while the sky turns and is cut cleanly where it meets the horizon at each moment.
- **Time and speed.** **Pause** holds the sky where it is, and **Restart the sky** starts again from the scenario's sky. A **Slow / Normal / Fast** choice sets the turning speed (half, once and twice the frame's speed; each button's tooltip gives the seconds per turn). The choice is kept across steps and visits, and starts at Slow when the system asks for reduced motion. The controls keep a fixed size, so nothing below them moves (the hours-passed label was removed for that reason, owner request 2026-11-30). The hint says that daylight hides the stars for part of each turn outdoors.
- **Tips for outdoors** (Phase 1 and the turning frames): every star rises at the same point on the horizon each night and sets at the mirror point (one that rises due east sets due west); halfway between the rising and setting points is due north or due south, where the star is highest. To tell whether a low star is rising or setting, line it up with a rooftop or treetop and watch for a few minutes. The sky turns about 15° an hour. A star rises about four minutes earlier each night, two hours a month, so the hours when a figure is up change through the year. The anwāʾ rest on the same idea: at dawn, as one mansion sets in the west, its watcher (*raqīb*) rises in the east (anwāʾ synthesis GK-11 and GK-12).

Sources for the tips: [star compass: rising and setting points](https://www.sciencelearn.org.nz/resources/622-the-star-compass-kapehu-whetu) · [stars rise four minutes earlier each night](https://openstax.org/books/astronomy/pages/4-3-keeping-time) · [the Southern Cross circles the south pole](https://earthsky.org/sky-archive/signpost-of-southern-skies/) · [Plummer: planetarium learning of celestial motion](https://deepblue.lib.umich.edu/handle/2027.42/84389)

Removed because they are faint or not needed to find north: γ Cephei, al-Farqadān, al-Ḥawḍ, al-Qafza al-Ūlā, al-Abyaḍ, al-Qurḥa, Kawkabā al-Firq, al-Thurayyā, al-Sāʿid, al-Ḥūt, al-ʿAwāʾidh and al-Dhiʾbān. They remain in the explorer. Methods outside the anwāʾ figures (for example the "halfway between the Dipper and the W" rule, which fails at Pekan because the two helpers are almost never up together) are not taught. Public sources for the two backup methods: [Mintaka rises due east](https://earthsky.org/tonight/orions-belt-and-the-celestial-bridge/) · [Southern Cross to the south pole](https://teara.govt.nz/en/diagram/7486/navigating-by-the-southern-cross).

## How nights are issued

1. The learner chooses a city and either **Live now** or **Random night**. There is no date to pick. `POST /api/v2/nights` issues the sky (IMP-029).
2. A random night is drawn from the year ahead, in a dark sky, with the phase's helper well up. A phase that starts from al-Jady gets a night with at least one helper up. **Another night** draws again.
3. An assessment uses a different night from the lesson, the camera opens facing a random direction, and the sky stays fixed across retries.
4. The model omits weather, terrain, extinction and refraction.
5. The ten fixed Pekan nights in the ScientificProfileV1 time domain remain as named scenarios for reviewers and tests.
