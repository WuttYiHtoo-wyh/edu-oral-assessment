# eduCLaaS Oral Assessment: learner prototype (Phase 1)

A clickable prototype of the 7 learner screens described in `../plan.md`. AI marking, transcription and the assessor voice are mocked.

```
npm install
npm run dev     # open http://localhost:5173 in Chrome or Edge
```

- Allow the microphone on the device check to see the real level meter and record-and-playback test. Without it, levels are simulated.
- The assessor speaks using the browser's built-in voice. You can turn this off in the **Prototype** panel (bottom left).
- The **Prototype** panel also jumps to any screen and simulates errors (microphone disconnected, offline, AI slow).
