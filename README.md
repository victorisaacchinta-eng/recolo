# Recolo

Read a page. Close it. Tell it back in Telugu, Hindi or English. Every line you remember lights up.

We forget most of what we read, and we notice it only when somebody asks. Recolo asks. The curtain opens, and a book stands on a small stage. You open it and read one page, or take a photo of a page from your own English book. Then the book falls shut, the curtain closes, the lamp goes out, and you say in your own language what you remember. A line lights only when you really said what stands in it. At the end Recolo asks about one line you left out.

**Try it:** https://recolo-read.vercel.app  
**See it in 82 seconds:** https://youtu.be/5ICmbqdqZow

## How it works

1. **Read** the page, or listen to it.
2. **Close the book** and say what you remember, in your own words. A line lights up when you told what it means. You do not have to repeat it word for word.
3. **Press "I am done"** to see the lines you left out. If you get stuck before, press "Ask me".

Allow the microphone, close the book and start anywhere. If you cannot speak right now, press "Type". There is a limit for each visitor and day, because every sentence costs a little. If the word "Practice" stands at the top, the page plays with recorded answers and cannot hear you.

## Why tell it back

Most AI answers for you. Recolo makes you answer.

In a study from 2006, students got a short text. One group had four times five minutes to read it. Another group had five minutes, and then wrote down three times, without looking, what they remembered. Five minutes later the readers were ahead. One week later they remembered 40 percent, and the group that had written it down from memory remembered 61 percent. ([Roediger and Karpicke, Psychological Science, 2006](https://pubmed.ncbi.nlm.nih.gov/16507066/))

It may also matter who does the work. In a small study at the MIT Media Lab, three groups of 18 people wrote an essay: with ChatGPT, with a search engine, or with nothing. Asked for one sentence from their first essay, 15 of the 18 who had used ChatGPT could not give a correct one. In each of the two other groups it was 2 of 18. ([Kosmyna and others, 2025](https://arxiv.org/abs/2506.08872). This is a preprint about writing, not about reading, and [other researchers](https://arxiv.org/abs/2601.00856) ask to read it with more caution.)

These are other people's studies. Nobody has tested yet whether Recolo helps you remember more.

## Start it on your computer

You need Node 22.

```
git clone https://github.com/victorisaacchinta-eng/recolo.git
cd recolo
npm install
npm run dev
```

Open http://localhost:5173. No key is needed. Recolo then runs in practice mode with recorded answers. That is enough to see everything except your own voice and your own book.

## How a line lights

Sarvam Prism gives a number for each line: did the speaker say this? Our own code decides. Below 90 the line stays dark. We would rather miss a line than light a wrong one, because a missed line can still be asked about at the end.

On 24 December we typed 82 sentences in Telugu, Hindi, English and mixed into Sarvam's playground and wrote down what Prism answered. 53 lines were really said in them: 50 lit up, 3 were missed, and nothing lit that was not said. We wrote these sentences ourselves, so they do not prove how well it works with other people's voices. The recorded numbers go through the rule again on every change.

Your speech goes to Sarvam in pieces, cut where you breathe. The longer you talk, the shorter a breath is enough, so a sentence is rarely cut in two. On 28 December we typed 26 longer tellings with a wrong sentence in them, or one that is not on the page, and cut them between the sentences in every way, 302 pieces: nothing lit that was not said. One thing stays: who says something, takes a breath and then takes it back, keeps the light.

The rule is one short file: [`src/shared/rule.ts`](src/shared/rule.ts).

## What we use from Sarvam

- **Document AI** reads the photo of a page from your own book.
- **Sarvam 105B** says what each line of it is about and writes the questions in three languages. It never writes the words of the page, they always come from the photo.
- **Saaras** hears you. You do not have to say which language you speak, and you can mix them.
- **Prism** judges every sentence.
- **Bulbul** asks the questions about a page from your own book aloud. On our own three pages the questions are only written. It has also read those pages aloud once, for people who would rather listen. The sound files lie ready in `public/voice/page`.

All five have answered with a real key since 25 December. The first sentence typed in Telugu on the live page came back with 97 for the line it told and at most 4 for the six others.

Around them: TypeScript, React and Vite for the page, Vercel Functions in Mumbai for the server, Upstash Redis for the limits, Vitest and Playwright for the tests.

## What happens to your voice

Your voice and your photo go to Sarvam AI to be understood. Recolo saves no voice, no photo and no text. Sarvam may keep a photo for up to 45 days.

A photo is made smaller in your browser before it is sent, and the place where it was taken is removed. A photo that is too dark or blurred is not sent at all.

## How we keep it safe

- **No account.** Recolo does not ask who you are. A sealed cookie only knows a random number, so that the pages of a day can be counted.
- **The key stays on the server.** Your browser never sees it. On every change a check looks for keys in all files, in the whole history and in the built page.
- **A limit before every call.** Each visitor, each internet address, each page and each day has one, and it is counted before Sarvam is asked. The button for your own book says how many pages you have left today. A photo that is no page of a book does not count, up to five times a day. An internet address is only kept scrambled, differently every day, and is gone after three days.
- **What a crash leaves behind:** the time, the job, one code word, the version and how often. There is no place in it for a voice, a photo, a text or a key.
- **The page talks only to its own server.** The browser is told to refuse everything else, and nobody can put Recolo into a frame on another page.
- **One switch turns every call to Sarvam off** within seconds, without publishing anything.

What this does not solve: somebody with many devices can use up the visitors' part of a day. Then the lamp rests until the next day.

## Where things are

| Folder | What is in it |
|---|---|
| `src/shared` | The pages, the rule, the recorded numbers, every sentence that can go wrong |
| `src/server` | Reading, hearing, judging, asking, and the limits |
| `src/ui` | The theatre around the book, the lamp, the microphone, the camera |
| `src/theatre` | The paper theatre: cut-out engravings that stand up when you remember a line |
| `api` | The ways into the server |
| `public` | Type, sounds, the cover and the photo of the old page |
| `tests` | Everything that is checked on every change |

`npm test` needs a Redis on port 6379, for example `docker run -p 6379:6379 redis:7-alpine`. `npm run test:page` opens the page in a browser and uses it.

## Who made it

A team of four, for the Sarvam Year-End Hackathon, 25 to 30 December 2026.

The code is under the MIT License. The start screen is remixed from three free pages by Instalanding, also MIT: the lamp and its beams from [Stage Light Launch Page](https://instalanding.ai/prompt/stage-light-launch-page), the fold of the cover from [Foldwise AI Product Designer Page](https://instalanding.ai/prompt/foldwise-ai-product-designer-page), the words that light one by one from [Speech Console Dashboard](https://instalanding.ai/prompt/speech-console-dashboard).

The cover is from a copy of [The Fables of Aesop](https://archive.org/details/fablesofaesopwit00herr), New York, Hurd and Houghton, 1869, scanned by the Boston Public Library and not in copyright. The gilded bird at the top left stands well for our first page. The velvet, the gold trimming and the boards are drawn by our own code, and the small pictures of the other stories show our own paper theatre. The type is Literata and Anek, both under the SIL Open Font License. The notes of the harp, the falling book cover, the paper, the pebbles, the water and the wings are made from recordings of the Versilian Community Sample Library, CC0. The drops are calculated. The old page is from a copy of Alice's Adventures in Wonderland printed in Chicago in 1900, scanned by the Library of Congress, in the public domain.

The paper theatre is cut from old engravings, all out of copyright. We cut them out and coloured them ourselves.

| Page | From |
| --- | --- |
| The Crow and the Pitcher | Crow, cottage, tree and evening sky: Thomas Bewick, [A History of British Birds](https://archive.org/details/britishbirds01bewiuoft), feather and water from its second volume. Pitcher: [Bewick's Select Fables](https://archive.org/details/bewicksselectfab00aesouoft). The crow that bends and the one that flies: the New York fables of our cover. The one that flies was an eagle, we gave it the beak of a crow. Sun: Camille Flammarion, L'Atmosphère, Paris 1888 |
| How far away is the storm? | Clouds and wind: Albrecht Dürer, The Apocalypse, 1498, [The Metropolitan Museum of Art](https://www.metmuseum.org/art/collection/search/388121), public domain. Hare, tortoise and traveller: the New York fables. Rain: Camille Flammarion, [The Atmosphere](https://archive.org/details/atmosphere00flamiala), New York 1874 |
| Down the Rabbit-Hole | Alice and her sister: drawn by Lewis Carroll himself for this very page, [1864](https://archive.org/details/AlicesAdventuresUnderGround1864). White Rabbit: [John Tenniel](https://archive.org/details/alicesadventures00carr3), 1865. Daisies: John Gerard, [The Herball](https://archive.org/details/herballorgeneral1633gera), London 1633 |
