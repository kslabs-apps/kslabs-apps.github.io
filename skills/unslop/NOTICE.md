# Notice

Adapted from unslop by Damir Sokolovsky, <https://github.com/heydamir/unslop>, pinned at commit `896748a3220f50b16070b065941d9abba9e9b4f3` (taken 2026-12-16). Licence: Creative Commons Attribution 4.0 International (CC BY 4.0), full text in `LICENSE`, summary at <https://creativecommons.org/licenses/by/4.0/>.

Changes made for KS-Suite (CC BY 4.0 section 3(a)(1)(B)):
- `SKILL.md`: trimmed. Removed the story-video section and its scripts, the screenshot and image-generation steps, the "wait for the user" stop, the right-to-left and CJK checklist lines and the links to files not copied. Pass 5 (type) and pass 3 (icons) now point to the offline families and icon rule of the suite's `DESIGN.md`; pass 8 (visuals) forbids image generation and network calls. Added a header that says the skill is a pre-release pass only.
- `references/signs.md`: the "Right to left" section removed, the credit link changed to the repository.
- Not copied, never run: `scripts/` (Playwright and ffmpeg story renderer and a page snapshot tool that fetches a URL), `references/tokens.md`, `rtl.md`, `cjk.md`, `visuals.md`, `effects.md`, `refs.md`, the reference images, `examples/`, `test/`, `agents/openai.yaml`, the plugin manifest. The upstream colour and type tokens name web font families; the suite uses its own tokens in `DESIGN.md`.
