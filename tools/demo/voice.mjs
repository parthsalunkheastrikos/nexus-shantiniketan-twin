// Turns narration lines into WAV files with Gemini speech.
// usage: GEMINI_API_KEY=... node tools/demo/voice.mjs <lines.json> <outDir> [voice]
// lines.json: [{ "id": "01-intro", "text": "...", "style": "optional" }]
// The key is read from the environment only. Never write it to a file. The text goes to Google: public wording only.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// The free tier allows about 10 requests a day per model: set GEMINI_TTS_MODEL to use the lite model for the rest.
const MODEL = process.env.GEMINI_TTS_MODEL ?? 'gemini-3.8-flash-tts'
const STYLE = 'calm, warm and confident product presenter, Indian English accent, clear, unhurried'
const [file, outDir, voice = 'Kore'] = process.argv.slice(2)
const key = process.env.GEMINI_API_KEY
if (!key || !file || !outDir) {
  console.error('Needs GEMINI_API_KEY, a lines file and an output folder.')
  process.exit(1)
}

async function speak(line) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: line.text, speech_metadata: { style: line.style ?? STYLE } }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice } } },
    }),
  })
  const body = await res.json()
  if (!res.ok) throw Object.assign(new Error(`${res.status} ${body.error?.status}: ${body.error?.message}`), { retry: res.status === 429 || res.status >= 500 })
  const data = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData?.data
  if (!data) throw Object.assign(new Error('No audio in the answer'), { retry: true })
  const wav = Buffer.from(data, 'base64')
  if (wav.toString('latin1', 0, 4) !== 'RIFF') throw new Error('The answer is not a WAV file')
  return wav
}

await mkdir(outDir, { recursive: true })
for (const line of JSON.parse(await readFile(file, 'utf8'))) {
  // A line already spoken is kept, so a rerun never spends quota twice. Delete the file to redo it.
  if (await access(join(outDir, `${line.id}.wav`)).then(() => true, () => false)) continue
  for (let attempt = 1; ; attempt++) {
    try {
      const wav = await speak(line)
      await writeFile(join(outDir, `${line.id}.wav`), wav)
      console.log(`${line.id}: ${((wav.length - 44) / 48000).toFixed(1)} s`)
      break
    } catch (e) {
      if (!e.retry || attempt === 4) throw e
      await new Promise((done) => setTimeout(done, attempt * 8000))
    }
  }
}
