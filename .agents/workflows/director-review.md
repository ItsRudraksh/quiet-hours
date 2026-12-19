# Workflow: Director Review Evidence Capture
1. Run `npm run build && npx tsc --noEmit` and confirm exit code 0.
2. Run `pwsh -File .\scripts\capture-evidence.ps1` from `C:\Coding\horror-game`.
3. Upload the generated `evidence\evidence_<timestamp>.zip` (or paste its log summary + screenshots) to Gemini 4 Neon for Director/Judge critique.
4. Wait for the next scoped brief before making further architectural edits.
