/** Hover-help for AI Assets providers (incl. ElevenLabs Sound Generation). */

export const ELEVENLABS_HELP = {
  'ai.section.generation': {
    title: 'Asset Generation',
    body: 'Opens the AI Assets workspace. Wizards guide multi-step pipelines; OpenArt for images/textures, Meshy / Tripo for 3D, and ElevenLabs for sound. Estimate cost, approve spend, then import results into the project asset pipeline.',
  },
  'ai.wizard.environment': {
    title: 'Room / Location wizard',
    body: 'Guided full-environment pipeline for rooms and locations: Brief → Concept (OpenArt) → 3D mesh (Meshy / Tripo / Tripo Studio) → Assemble in Level. Each paid step uses that provider’s Estimate / Generate — the wizard never spends.',
    tips: 'Interior uses Environment Concept (Interior); Outdoor uses the outdoor template. Attach the concept image on Meshy after Generate.',
  },
  'ai.wizard.prop': {
    title: 'Prop wizard',
    body: 'Guided prop pipeline: Brief → Concept (OpenArt Prop template) → 3D mesh (Meshy / Tripo / Tripo Studio) → place in Level. Each paid step uses that provider’s Estimate / Generate — the wizard never spends.',
    tips: 'Prefer an isolated three-quarter concept for Image-to-3D. Attach the concept image on Meshy after Generate.',
  },
  'ai.wizard.character': {
    title: 'Character wizard',
    body: 'Guided character pipeline: Brief → Concept (OpenArt Character template) → 3D mesh (Meshy / Tripo / Tripo Studio) → Avatars floating window. Each paid step uses that provider’s Estimate / Generate — the wizard never spends.',
    tips: 'Use Category Character on mesh providers for height / facing. Auto-rig remains a separate paid step.',
  },
  'ai.wizard.seedConcept': {
    title: 'Seed OpenArt (no spend)',
    body: 'Composes the wizard’s concept prompt from your brief and opens OpenArt with it filled in. You still Estimate and approve Generate there.',
  },
  'ai.wizard.seedMesh': {
    title: 'Seed mesh provider (no spend)',
    body: 'Opens Meshy, Tripo, or Tripo Studio with the brief. Attach the concept image as the Image-to-3D reference when the provider needs one, then Estimate / Generate.',
  },
  'ai.wizard.openAssemble': {
    title: 'Open assemble workspace',
    body: 'Switches to Level (Room / Prop) or Avatars (Character wizard) so you can place or preview the imported mesh. No AI spend.',
  },
  'ai.wizard.environment.seedConcept': {
    title: 'Seed OpenArt (no spend)',
    body: 'Composes the Environment Concept prompt from your brief and opens OpenArt with it filled in. You still Estimate and approve Generate there.',
  },
  'ai.wizard.environment.seedMesh': {
    title: 'Seed mesh provider (no spend)',
    body: 'Opens Meshy, Tripo, or Tripo Studio with the location brief. Attach the concept image as the Image-to-3D reference when the provider needs one, then Estimate / Generate.',
  },
  'ai.wizard.environment.openLevel': {
    title: 'Open Level workspace',
    body: 'Switches to Level so you can place the imported mesh, carve a matching subtractive room, and add sky / lighting. No AI spend.',
  },
  'ai.provider.openart': {
    title: 'OpenArt provider',
    body: 'Live image provider driven by the OpenArt CLI. Connect/log in from Generation Settings before estimating or generating.',
  },
  'ai.provider.meshy': {
    title: 'Meshy provider',
    body: 'Image-to-3D for static environment props via the official Meshy CLI. Use Log in for browser OAuth. Estimate and approve credits before each paid task.',
    tips: 'Install: npm install -g meshy-cli (Node 22.12+). Game Prop preset: Smart Topology T2.5, 5k triangles, meshy-7 PBR @ 2K.',
  },
  'ai.provider.tripo': {
    title: 'Tripo provider (CLI)',
    body: 'Text/image/mesh tools via tripo-cli using Tripo developer API credits. Separate from Tripo Studio MCP.',
  },
  'ai.provider.tripoStudio': {
    title: 'Tripo Studio provider (MCP)',
    body: 'Image/text to 3D through Tripo Studio MCP (OAuth). Spends Studio subscription credits — not the CLI API pool. Estimate → approve before Generate.',
    tips: 'Log in opens Studio authorization. After the browser allows access, click Refresh. Docs: https://msapi.tripo3d.ai/mcp',
  },
  'tripoMcp.login': {
    title: 'Tripo Studio Log in',
    body: 'Starts OAuth against Tripo Studio MCP. Complete sign-in in the browser — the panel connects when done (or click Refresh). Tokens stay under .tripo-mcp/ on this machine. Studio balance is not available through MCP; check Membership on studio.tripo3d.ai.',
  },
  'tripoMcp.mode': {
    title: 'Tripo Studio mode',
    body: 'Generation / Processing / Animation modes mapped to Studio MCP tools (same shape as CLI Tripo). Mesh generate modes use Category + quality Presets. Processing and Auto-rig need a succeeded Studio modelId from an earlier generate.',
  },
  'tripoMcp.reference': {
    title: 'Tripo Studio reference',
    body: 'Image to 3D and Image to multiview need a reference. Drop a Project Art image, pick a tray thumb, or Import Image. Multiview to 3D uses Front (required) plus optional Left / Right / Back.',
  },
  'tripoMcp.prompt': {
    title: 'Tripo Studio prompt',
    body: 'Text description for text-to-model (max 1024 characters).',
  },
  'tripoMcp.category': {
    title: 'Tripo Studio category',
    body: 'Object (default Medium quality) or Character (default High). Separate from CLI Tripo Category.',
  },
  'tripoMcp.pose': {
    title: 'Pose',
    body: 'Shown when Category is Character. Default / T-pose / A-pose. On Text to 3D, pose lines are appended to the prompt (same wording as CLI Tripo). On Image / Multiview to 3D a warning appears: Pose does not reshape the reference — switch to Text to 3D or use CLI Tripo Image to 3D (pose prep).',
    tips: 'A-pose is usually easier for Auto-rig than a tight T-pose.',
  },
  'tripoMcp.preset': {
    title: 'Tripo Studio generation preset',
    body: 'Quality recipes: High / Medium / Low / High (Quad). No Stylized. Object Medium ≈ 30 Studio credits (HD + 2K + PBR); High Quad adds 4K texture and HD quad surcharge.',
    tips: 'Presets fill a readable texture prompt when textures are on.',
  },
  'tripoMcp.faceLimit': {
    title: 'Face limit',
    body: 'Target triangle/quad budget sent to Tripo Studio MCP (500–2,000,000). Not a guaranteed final count.',
  },
  'tripoMcp.texturePrompt': {
    title: 'Texture prompt',
    body: 'Optional material steer sent as texture_prompt when Generate textures is on. Quality presets fill a readable-maps line.',
  },
  'ai.provider.soon': {
    title: 'Coming soon provider',
    body: 'Layout placeholder only. Selecting it shows a Coming Soon panel — no jobs run.',
  },
  'ai.provider.elevenlabs': {
    title: 'ElevenLabs provider',
    body: 'Speech, music, SFX, dialogue, speech-to-speech, and audio isolation via the official ElevenLabs CLI. Sign in with browser login; the editor never stores your API key. Estimate (proxy credits) then approve before each paid generate. Import copies audio into Sounds/.',
    tips: 'Install the ElevenLabs CLI (scoop / docs), then elevenlabs auth login. After generate, the Result Preview column (right pane) has four panels: Preview, Trim (local clip edits), Transcript & Align (Transcribe / Align), and Import. Dialogue workspace binding is not in this slice.',
  },
  'ai.elevenlabs.refresh': {
    title: 'Refresh ElevenLabs status',
    body: 'Re-checks CLI install and auth, and reloads the voice list when signed in.',
  },
  'ai.elevenlabs.login': {
    title: 'Sign in to ElevenLabs',
    body: 'Runs `elevenlabs auth login` so you can sign in in the browser. Credentials stay in the CLI store — BloodBound never reads the key.',
  },
  'ai.elevenlabs.mode': {
    title: 'Generation mode',
    body: 'Speech, Music, Sound Effects, Dialogue (multi-voice lines), Speech-to-Speech (voice changer), or Audio Isolation. STS and Isolation need source audio from Import or Sounds/.',
  },
  'ai.elevenlabs.mode.speech': {
    title: 'Speech mode',
    body: 'Text-to-speech via `elevenlabs say` or `text-to-speech convert`. Pick an optional voice, then Estimate → Generate.',
  },
  'ai.elevenlabs.mode.music': {
    title: 'Music mode',
    body: 'Prompted music via `elevenlabs music compose`. Optional duration in seconds. The compose request uses the prompt; Seed is not sent.',
  },
  'ai.elevenlabs.mode.sfx': {
    title: 'Sound Effects mode',
    body: 'Text-to-SFX via `elevenlabs text-to-sound-effects convert`. Optional duration in seconds.',
  },
  'ai.elevenlabs.speechText': {
    title: 'Speech text',
    body: 'Words the voice will speak. Required for Speech mode.',
  },
  'ai.elevenlabs.voice': {
    title: 'Voice',
    body: 'ElevenLabs voice from your account. Required for dialogue lines and speech-to-speech; optional for Speech (Default uses `say`).',
  },
  'ai.elevenlabs.prompt': {
    title: 'Prompt',
    body: 'Describe the music or sound effect to generate.',
  },
  'ai.elevenlabs.duration': {
    title: 'Duration',
    body: 'Optional length in seconds. Music and SFX use CLI duration flags when set. Drag the number sideways or click it to type; the dim number is only a place to start, and nothing is sent until you change it. The × goes back to unset.',
  },
  'ai.elevenlabs.promptInfluence': {
    title: 'Prompt influence',
    body: 'SFX only, 0 to 1. Higher follows your prompt more closely; lower gives the model more freedom, so results vary more. Drag the number sideways or click it to type. Unset leaves it out and ElevenLabs uses its own default; the dim number is only a place to start. The × goes back to unset.',
  },
  'ai.elevenlabs.stability': {
    title: 'Stability',
    body: 'Speech voice setting, 0 to 1. Lower is more expressive and varies more from take to take; higher is steadier and flatter. Needs a Voice. Drag the number sideways or click it to type. Unset leaves it out so the voice keeps its own setting. The × goes back to unset.',
  },
  'ai.elevenlabs.similarity': {
    title: 'Similarity',
    body: 'Speech voice setting, 0 to 1: how closely the result sticks to the chosen voice. Needs a Voice. Drag the number sideways or click it to type. Unset leaves it out so the voice keeps its own setting. The × goes back to unset.',
  },
  'ai.elevenlabs.style': {
    title: 'Style',
    body: 'Speech voice setting, 0 to 1: how much the voice\'s speaking style is exaggerated. 0 adds none. Needs a Voice. Drag the number sideways or click it to type. Unset leaves it out so the voice keeps its own setting. The × goes back to unset.',
  },
  'ai.elevenlabs.speed': {
    title: 'Speed',
    body: 'Speech voice setting, 0.5 to 2: how fast the voice talks. 1 is normal speed. Needs a Voice. Drag the number sideways or click it to type. Unset leaves it out so the voice keeps its own setting. The × goes back to unset.',
  },
  'ai.elevenlabs.seed': {
    title: 'Seed',
    body: 'Optional whole number. Using the same seed with the same text and settings asks ElevenLabs for the same result again, which is not guaranteed. Unset picks a random seed each time. Drag the number sideways or click it to type; the × goes back to unset.',
  },
  'ai.elevenlabs.dialogue': {
    title: 'Dialogue line',
    body: 'Each line pairs spoken text with a voice. Add or remove lines; unique voices are capped at 10.',
  },
  'ai.elevenlabs.source': {
    title: 'Source audio',
    body: 'Import a local audio file into staging, or copy an existing Sounds/ clip. Required for Speech-to-Speech and Audio Isolation.',
  },
  'ai.elevenlabs.removeNoise': {
    title: 'Remove background noise',
    body: 'Optional STS flag that runs audio isolation on the input before voice conversion.',
  },
  'ai.elevenlabs.estimate': {
    title: 'Estimate ElevenLabs spend',
    body: 'Builds a bound estimate with a proxy credit figure. Confirm before Generate. Verify costs against ElevenLabs billing.',
  },
  'ai.elevenlabs.generate': {
    title: 'Generate with ElevenLabs',
    body: 'Shows a spend confirmation, then runs one paid CLI generate into staging. No auto-retry.',
  },
  'ai.elevenlabs.import': {
    title: 'Import to Sounds',
    body: 'Copies the current staging file into Content Browser under Sounds/ as an audio asset. Trim/fade edits already applied to staging are what get imported.',
  },
  'ai.elevenlabs.volume': {
    title: 'Preview volume',
    body: 'Local playback level for the Result Preview player. Does not change the staged file or Import.',
  },
  'ai.elevenlabs.loop': {
    title: 'Loop preview',
    body: 'Repeats the staging clip in the Result Preview player. Preview-only — not written into the file.',
  },
  'ai.elevenlabs.waveform': {
    title: 'Waveform',
    body: 'Peaks from the staging audio. Click to seek; use Set In / Set Out at the playhead to mark a trim region. Markers and the shaded band show the current In–Out range.',
    tips: 'Apply Trim rewrites staging as WAV. Region tools stay disabled until a generate (or mode run) leaves audio in staging.',
  },
  'ai.elevenlabs.setIn': {
    title: 'Set In',
    body: 'Marks the trim region start at the current playhead on the Result Preview waveform.',
  },
  'ai.elevenlabs.setOut': {
    title: 'Set Out',
    body: 'Marks the trim region end at the current playhead.',
  },
  'ai.elevenlabs.applyTrim': {
    title: 'Apply Trim',
    body: 'Cuts the staging clip to the In/Out region (optional fade), writes a new WAV into staging. Free local edit — no ElevenLabs spend.',
    tips: 'Needs a valid In before Out. Remounts the player on the trimmed staging file.',
  },
  'ai.elevenlabs.resetRegion': {
    title: 'Reset Region',
    body: 'Clears In and Out markers without changing the staging file.',
  },
  'ai.elevenlabs.fadeIn': {
    title: 'Fade in',
    body: 'Milliseconds of fade applied at the start of the trimmed clip when you Apply Trim (0–500). Local only.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'ai.elevenlabs.fadeOut': {
    title: 'Fade out',
    body: 'Milliseconds of fade applied at the end of the trimmed clip when you Apply Trim (0–500). Local only.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'ai.elevenlabs.transcribe': {
    title: 'Transcribe',
    body: 'Runs ElevenLabs speech-to-text on the staging file (estimate → approve). Fills Alignment text when empty and shows the transcript in the Transcript & Align panel.',
    tips: 'Paid CLI tool — confirm the proxy credit spend. Verify against ElevenLabs billing.',
  },
  'ai.elevenlabs.align': {
    title: 'Forced Align',
    body: 'Runs ElevenLabs forced alignment of Alignment text against the staging audio (estimate → approve). Shows word timings in the Transcript & Align panel.',
    tips: 'Needs Alignment text (Transcribe first or paste). Paid CLI tool — confirm spend before run.',
  },
  'ai.elevenlabs.alignText': {
    title: 'Alignment text',
    body: 'Transcript used for forced alignment. Auto-filled from Transcribe when available; edit before Align…',
  },
};
