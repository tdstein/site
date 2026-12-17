# Personal Website

This is my personal website. It's simple and fast.

## Deployment

[GitHub Pages](https://pages.github.com/) automatically publishes commits to the `main` branch.

The [Pages workflow](.github/workflows/pages.yml) publishes `index.html`, `CNAME`, and the HTML and JavaScript in `games/park/`. The game tests stay out of the deployment. Add any future local assets to the staging step.

To switch from branch publishing, first merge the workflow into `main`. In **Settings → Pages**, set **Source** to **GitHub Actions**. Then run **Deploy to GitHub Pages** from the **Actions** tab on `main` or wait for the next push.

## Built With

* [HTML5](https://whatwg.org/) - HTML
* [GitHub Pages](https://pages.github.com/) - Hosting

## Authors

* **Taylor Steinberg** - *Initial work* - [GitHub](https://github.com/tdstein)

