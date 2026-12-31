# Working in this repo

- **Ship finished work through a pull request.** When a project (or a change to one)
  is finished and its checks pass, push its branch, open a pull request, and land it
  with `mercurius-agent integrate`, not GitHub's Merge button. Its release deploys
  https://interwebs.danielzn.com from the Mac (work merged on GitHub anyway goes live
  with `mercurius-agent integrate release --force`). Take these steps without waiting
  to be asked. Where `mercurius-agent` isn't available, stop at the open pull request.
  Cloudflare doesn't build this repo.
- This repository is public, and so are its branches and pull requests: push only
  finished work, with nothing personal or secret in it.
- Before pushing, run the project's own checks (for example `npm run check` in
  its folder) and the site check from the root: `npm run check`.
- New projects go in their own top-level folder with an `index.html`; see
  README.md for the conventions (relative asset paths, title card metadata,
  `cover.png`).
