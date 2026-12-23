# For coding agents

Read [AUTHORING.md](AUTHORING.md) and [src/sdk.ts](src/sdk.ts), then edit only `src/Plugin.tsx`, `src/plugin.json` and files you add under `src/`.

- Run `node cli.mjs all` after each change. It prints the first problem in plain words.
- Fix the plugin, not the checks. Don't edit `tools/`, `test/`, `cli.mjs` or `src/sdk.ts`.
- To see it, open the preview, or take a picture: `chromium --headless=new --window-size=1300,900 --screenshot=out.png "file://$PWD/dist/<id>.preview.html#games=awkward&size=phone"`. Games: `evening`, `empty`, `one`, `awkward`, `many`. Windows: `phone`, `small`, `tablet`, `desktop`, `tv`.
- Use made-up teams and channels only.
- When you report, say which geometry you chose and that it hasn't been run in the app.
