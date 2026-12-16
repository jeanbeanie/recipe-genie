# Recipe Genie

A small web app that uses OpenAi to generate customizable recipes based on uploaded images of meals.

## Development

- `pnpm format` formats the code with Prettier, `pnpm format:check` is the check CI runs
- Prettier skips markdown and `pnpm-lock.yaml`
- run once per clone so local `git blame` skips the formatting commit: `git config blame.ignoreRevsFile .git-blame-ignore-revs`
