# Learning the anwāʾ sky at UMPSA Pekan (Malaysia)

The learner practises one journey at UMPSA Pekan (3.55° N). Watch the sky turn. Learn two bright northern helpers and one straight guide from each to al-Jady. Turn al-Jady into True North, with bright backups for a learner facing the wrong way. Then face the Qibla. The six phases keep the five report skills (KC-01 to KC-05). The constellation figure lines stay unmodified. This is a review-preview curriculum pending Arabic, cultural and educational review.

## How the phases are divided

Each phase teaches one new idea, in the order a learner needs it outdoors. It starts with a short worked example (the walkthrough, paced by the learner one step at a time) before an assessment on another night. Support fades as BKT mastery rises (lines with names, then lines only, then none). Phase 6 mixes both helpers in an unfamiliar sky, so the learner must first decide which helper is up. This follows the segmenting and worked-example principles: user-paced steps for new, complex material, and worked examples whose support fades toward independent problem solving. It also follows research on retrieval across varied examples for transfer. [Mayer, segmenting principle](https://www.cambridge.org/core/books/multimedia-learning/segmenting-principle/37240877DDA0362355ADB39936027982) · [Renkl, worked-examples principle](https://www.cambridge.org/core/books/cambridge-handbook-of-multimedia-learning/workedout-examples-principle-in-multimedia-learning/5A8A07C14A2911C49982D19950EF5307) · [Plummer, Wasko and Slagle](https://pure.psu.edu/en/publications/children-learning-to-explain-daily-celestial-motion-understanding/) · [Butler and colleagues](https://pubmed.ncbi.nlm.nih.gov/29265856/)

| Phase | Walkthrough | Assessment |
| --- | --- | --- |
| 1. The turning sky | Stars rise in the east (each at the same point every night) and set at the mirror point in the west, with how to tell rising from setting outdoors. The globe turns. Everything circles one point near al-Jady. Al-Jady is low at Pekan. The example shows where the sky appears nearly still and identifies the helper visible that night. | None. The phase ends with the next phase. |
| 2. Banāt Naʿsh | The seven stars (four-star bier, three daughters). The guide on a still sky. The figure **turning around al-Jady** along its nightly path, with the guide. Al-Jady. | Point to Banāt Naʿsh (KC-01), then al-Jady (KC-03). |
| 3. Dhāt al-Kursī | The five-star zigzag. The guide on a still sky. The zigzag **turning around al-Jady** along its nightly path, with the guide. Al-Jady. | Point to the zigzag (KC-02), then al-Jady (KC-03). |
| 4. True North | Al-Jady. Straight down to the horizon is True North. The four directions. **Facing the wrong way:** al-Naẓm, the Southern Cross of al-Shamārīkh, and Suhayl, each **turning** along its nightly path, so the learner sees where it rises and sets and when its guide helps. | Estimate True North (KC-04) from a random starting direction. |
| 5. The Qibla | True North, then turn 292° 07′ clockwise (67° 53′ left of north). | True North (KC-04), then the Qibla (KC-05). |
| 6. The whole way | A short review of whichever helper is up, or straight to the assessment. | Identify the helper that is up, reach al-Jady, face north, then the Qibla. |

The path stays beside the sky during exploration, instruction and assessment. A narrow rail retains phase numbers, checkmarks and totals. Open the list icon for skill names on small screens.

### Phase rings

Each phase has a ring around its number with **one segment per skill its assessment scores**, clockwise from the top in the order of the skill names listed under the phase (the validator requires the ring skills to be exactly the skills of the phase's route steps): Phase 2 has Find Banāt Naʿsh and Find al-Jady, Phase 3 Find Dhāt al-Kursī and Find al-Jady, Phase 4 Face True North, Phase 5 Face True North and Face the Qibla, Phase 6 all five. Phase 1, which has no assessment, has one segment that is finished once the walkthrough has been watched to the end.

| Segment | Meaning | Drawn as |
| --- | --- | --- |
| Not yet | No correct answer for the skill yet | thin dashed grey |
| Finished | At least one correct answer for the skill in an assessment | solid cyan |
| Mastered | The server's BKT mastery is at or above the configured threshold (0.85) | thicker solid gold |

When every segment is mastered (or Phase 1 has been watched) the number becomes a gold ✓. A mastered skill can fall back to finished after wrong answers, as BKT mastery falls. The rings show no percentages. Status is given by colour and by stroke together, each segment names its skill and status in a tooltip, and the phase button's accessible name lists every skill with its status (WCAG [1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) and [1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast)). A legend sits under the list. The design follows the per-skill mastery icons of [Khan Academy](https://support.khanacademy.org/hc/en-us/articles/115002552631), reduced to three states.

The mastered decision comes from the server (`meetsMasteryThreshold` in `/api/v2/progress`, and `masteryThresholdStatus` in each answer's trace). The rings follow each answer at once, and reload from the stored progress of a signed-in account; without accounts they last until the page is reloaded.

## Learner experience in the full app

The Riyadh demo remains a separate static experience. For the full Pekan path, use `npm run preview:review` with the local MySQL database configured. Sign in to load the account’s history. Selecting a phase while signed out opens sign-in and continues to the selected example. The technical fixture retains developer controls.

**Progress has two meanings.** A check means the orientation was watched to the end or a phase assessment finished. The ring segments show the skills shared across phases. Completing a phase is independent of meeting each skill’s BKT threshold. Opening an example never updates mastery. Only assessment answers enter the existing observation and update policies.

**Choosing what to do next.** Start with the earliest available unfinished phase. Once every phase is complete, review the first phase with a skill below the server threshold. When all skills meet it, repeat the final mixed exercise. This is a navigation suggestion, never an eligibility gate. On the explorer, selecting a skill opens the first available phase that teaches it. During a lesson, follow the highlighted step control. The compact rail opens the phase list before switching activities.

| Moment | What the learner sees | Why |
| --- | --- | --- |
| Example | Sky beside the instructions, or above them on a phone. Replay recentres the example. | Keep the object visible while reading and give control over pacing. |
| Teaching | A demonstration with optional replay, pause and time comparison. Questions appear only during assessment. | Learners can watch without needing to answer. |
| Incorrect | Feedback about this task, the same sky, an editable answer and a way back to the example | The learner can act on feedback before moving on. Returning to the example leaves the round. |
| Correct | The submitted view holds. A gold ring identifies the accepted star, or the chosen set remains highlighted. A direction stays in view. | The learner can connect the answer to what they saw before advancing. |
| Ungraded | The submitted direction holds and is explicitly labelled ungraded | A measurement alone does not establish success. |
| Round end | One result per step, a distinction between first try and retry, and a separate server mastery decision when met | Choose the next phase, repeat practice or review the example. |
| Connection or concurrent change | An error or a reissued question. No local success assumption. | The server remains authoritative. |

Scope changes between a globe and a local view are immediate. On longer turns, the camera moves around the horizon without flipping through the zenith. Traces and accelerated sky rotation wait until the camera settles or the learner interrupts it. Reduced motion skips flights and begins turning examples paused.

### Design evidence and limits

- [PhET's implicit scaffolding framework](https://arxiv.org/abs/1306.6544) identifies cueing, feedback, affordances and constraints in interactive simulations. UFUQ uses one active task at a time and delays the accepted-star marker until success. The exact colour and layout are design choices.
- [The IES practice guide on organising instruction](https://ies.ed.gov/ncee/wwc/Docs/PracticeGuide/20072004.pdf) recommends alternating worked examples with problems and using retrieval. The example leads to independent action on a server-issued sky. A new attempt may repeat a sky.
- [Shute's formative feedback review](https://onlinelibrary.wiley.com/doi/10.1002/j.2333-8504.2007.tb02053.x) informs the use of task-specific guidance and another attempt. The retry result is distinguished from independent first-try evidence.
- [EEF's mastery learning evidence summary](https://educationendowmentfoundation.org.uk/education-evidence/teaching-learning-toolkit/mastery-learning) describes varying time to reach learning outcomes and rates the evidence as limited. UFUQ does not use speed to establish mastery. A learner may spend time panning, reading Arabic or using a keyboard.
- [W3C guidance on obscured focus](https://www.w3.org/WAI/WCAG22/Techniques/failures/F110.html) motivates reserving scroll space around the controls. Browser checks do not establish accessibility equivalence.

The [Moodle completion guide](https://docs.moodle.org/502/en/course/report/progress/index) and [Khan Academy mastery design](https://support.khanacademy.org/hc/en-us/articles/115002552631-What-are-Course-and-Unit-Mastery) informed the separate activity and skill displays. The camera design follows the use of easing and completion in [Cesium](https://cesium.com/learn/cesiumjs-learn/cesiumjs-camera/) and the motion preferences in [MapLibre](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/) and [W3C guidance](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions). UFUQ keeps its own renderer. The exact movement timings and recommendation order are local design choices.

These are implementation hypotheses. A usability review should check whether a beginner can point out the accepted star, explain a retry, distinguish a correct answer from mastery and choose a next step unaided. Transfer to a real sky remains unevaluated.

## The guide lines

Every guide is one straight great circle drawn from bright stars of the figures in this sky culture. It is clipped at the horizon and never bent toward its target. The numbers below were checked on the Hipparcos rows with proper motion to 2026, and in the issued Pekan skies. Learner text states the method only.

| Guide | How it is drawn | Accuracy |
| --- | --- | --- |
| Banāt Naʿsh → al-Jady | From the fainter front bier star (Merak) through the brighter one (Dubhe), 5.3 gaps on, with five gap marks. | The line passes 1.9° from al-Jady. |
| Dhāt al-Kursī → al-Jady | The two outer strokes (β→α, ε→δ Cas) are extended until they meet, then one line runs from that point through the middle star (γ Cas) for five more of those gaps. | It ends 0.7° from al-Jady. No straight line through two zigzag stars passes within 5° of al-Jady, and the "middle star" line misses by 13.5°, so the strokes are needed. |
| Al-Naẓm → east or west | Straight down from the leading star of the row (Mintaka, 0.3° from the celestial equator), shown only while it is up and at most 60° high. | Within 1.2–4.2° of due east or west on the Pekan nights. The step says which way to turn to face north. |
| Southern Cross of al-Shamārīkh → south | From the orange head star (γ Cru) through the bright foot star (α Cru), 4.5 bar lengths. While the sky turns it is drawn only while α Cru is at least 8° up. | Reaches the horizon within 1.4–7.6° of due south on the Pekan nights. Over a whole turn it stays within about 11° while α Cru is 8° or more up, but reaches about 24° just after rising or before setting, which is why it is hidden then. |

Al-Jady stands only 2.9–4.2° above the north horizon at Pekan. The text therefore says where the line ends, and that haze can hide the star itself.

## Turning figures and nightly paths

A still picture suggests that a figure always sits where it was shown. Learners commonly believe that stars keep their place, and they first need the idea of the horizon to understand the daily motion ([TASTE project, Bekaert and colleagues](https://arxiv.org/abs/2405.19741); [Merle and Dusseau](https://ife.ens-lyon.fr/publications/edition-electronique/didaskalia/INRP_RD009_9.pdf)). So wherever a figure's place matters, the sky turns:

- **Order.** Each helper's guide is first learnt on a still sky (one new idea at a time), then shown turning with its figure, so the learner sees that the same construction works at every hour the figure is up. The Phase 4 backups and Suhayl turn as well.
- **The nightly path.** One bright star of the turning figure draws its path: a dotted circle around the pole that stays put while the star runs along it. Three fixed marks show **Rises here**, **Highest** and **Sets here**; the ground hides the part below the horizon, so the learner sees the figure disappear. The text gives the same facts from the scenario's own sky (`{pathRises}`, `{pathHighest}`, `{pathSets}`, `{pathHours}`, `{pathNow}`), for example that at Pekan Banāt Naʿsh rises in the north-north-east, is highest due north at about 32° and is up for about 13 hours of each turn.
- **Guides that turn.** A guide keeps its whole length while the sky turns and is cut cleanly where it meets the horizon at each moment. A backup guide is drawn only at heights where it gives the direction: al-Naẓm's vertical while its star is above the horizon and at most 60° up, the Southern Cross ray while α Cru is at least 8° up.
- **Time and speed.** **Pause** holds the sky where it is, and **Restart the sky** starts again from the scenario's sky. A **Slow / Normal / Fast** choice sets the turning speed (half, once and twice the frame's speed; each button's tooltip gives the seconds per turn). The choice is kept across steps and visits, and starts at Slow when the system asks for reduced motion. The controls keep a fixed size, so nothing below them moves (the hours-passed label was removed for that reason, owner request 2026-11-30). The hint says that daylight hides the stars for part of each turn outdoors.
- **Tips for outdoors** (Phase 1 and the turning frames): every star rises at the same point on the horizon each night and sets at the mirror point (one that rises due east sets due west); halfway between the rising and setting points is due north or due south, where the star is highest. To tell whether a low star is rising or setting, line it up with a rooftop or treetop and watch for a few minutes. The sky turns about 15° an hour, about one fist at arm's length every 40 minutes. A star rises about four minutes earlier each night, two hours a month, so the hours when a figure is up change through the year. The anwāʾ rest on the same idea: at dawn, as one mansion sets in the west, its watcher (*raqīb*) rises in the east (anwāʾ synthesis GK-11 and GK-12).

Sources for the tips: [star compass: rising and setting points](https://www.sciencelearn.org.nz/resources/622-the-star-compass-kapehu-whetu) · [stars rise four minutes earlier each night](https://openstax.org/books/astronomy/pages/4-3-keeping-time) · [a fist at arm's length is about 10°](https://earthsky.org/astronomy-essentials/sky-measurements-degrees-arc-minutes-arc-seconds/) · [the Southern Cross circles the south pole](https://earthsky.org/sky-archive/signpost-of-southern-skies/) · [Plummer: planetarium learning of celestial motion](https://deepblue.lib.umich.edu/handle/2027.42/84389)

Removed because they are faint or not needed to find north: γ Cephei, al-Farqadān, al-Ḥawḍ, al-Qafza al-Ūlā, al-Abyaḍ, al-Qurḥa, Kawkabā al-Firq, al-Thurayyā, al-Sāʿid, al-Ḥūt, al-ʿAwāʾidh and al-Dhiʾbān. They remain in the explorer. Methods outside the anwāʾ figures (for example the "halfway between the Dipper and the W" rule, which fails at Pekan because the two helpers are almost never up together) are not taught. Public sources for the two backup methods: [Mintaka rises due east](https://earthsky.org/tonight/orions-belt-and-the-celestial-bridge/) · [Southern Cross to the south pole](https://teara.govt.nz/en/diagram/7486/navigating-by-the-southern-cross).

## How nights are issued

1. The ten Pekan nights lie inside the time domain `[2025-09-03T00:00:00Z, 2026-05-31T00:00:00Z)`. Five are Banāt Naʿsh nights (sidereal time 8.4–16.0 h) and five Dhāt al-Kursī nights (20.5–4.2 h). Nights of each helper are 1.58–2.22 h of sidereal time apart, so each assessment shows a rotated sky. **Compare another time** opens a paired night of the same phase.
2. Starting an assessment draws an eligible night different from the worked example and the learner's last assessment. The camera opens facing a random azimuth, and the sky stays fixed across retries.
3. A still frame is shown only when its stars are above the geometric horizon (a whole helper figure). The turning frames of Phase 4 are shown on every night: when their star starts below the horizon, the text says so and the turning sky brings it up. The model omits weather, terrain, extinction and refraction.
