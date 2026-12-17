# Repository Guidelines

## Project Structure and Deployment

Edit `index.html` for the entire site. The head contains metadata, a Gravatar favicon link, and inline CSS. The body contains navigation, a biography, and a list of articles and videos. There is no separate asset directory.

`README.md` describes deployment. GitHub Pages automatically publishes commits to `master`. Change `CNAME` only when updating the custom domain, currently `www.taylorsteinberg.com`.

## Local Development

The site requires no dependency installation or build step. From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1` and open [the local homepage](http://127.0.0.1:8000/). Refresh after saving changes. Press Ctrl+C to stop the server.

## HTML and CSS Style

- Indent HTML and CSS with four spaces per nesting level. Use lowercase element names and double-quoted attributes.
- Keep styles in the existing `<style>` block. Use one declaration per line and match the surrounding element selectors.
- Add each article or video as a separate `<li>` in the existing list. Use the publication or video title as the link text.

## Manual Testing

The repository has no automated test suite, coverage threshold, formatter, or linter. Before submitting page changes, check the local preview.

1. Compare the layout at 800px and 801px to verify the responsive breakpoint. At phone width, check that long titles wrap without horizontal scrolling.
2. Follow each changed link and confirm its destination. Verify that Home returns to the local page.
3. Run `git diff --check` to catch whitespace errors in unstaged changes.

## Commits and Pull Requests

History favors short, capitalized subjects. Name the change directly, as in `Update Posit link in index.html`.

In the pull request, summarize the change and list the checks performed. Link any related issue and include desktop and mobile screenshots for layout changes.
