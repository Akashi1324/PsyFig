# Contributing to PsyFig

## Reproduce an issue

Start with a built-in example or a small synthetic CSV. Include the browser, chart type, display language, steps, expected result and actual result. For a numerical discrepancy, include an independent calculation and the intended unit of analysis.

Never post real study files, participant identifiers, private project exports, unpublished protocols or screenshots with identifiable information. Recreate the issue with simulated values.

## Work locally

The app uses native browser APIs. Development has been tested with Python 3.13 and Node.js 24. No npm or pip dependencies are required.

1. Edit the source modules, CSS or `index.html`. Open `index.html` in a browser to check the source version.
2. Run the commands below from the project root.
3. Open `PsyFig.html` and test the changed workflow in Journal and Slides views. Verify the English and Japanese labels and inspect the exported file at its intended size.
4. Review the Git diff and the list of staged paths. The ignore rules exclude unlisted files by default. Review the contents of any new file before adding its exact path.

```sh
python3 build.py
node make-examples.js
node --test test-*.js
```

The build replaces the generated HTML file. The example generator replaces only the three named demo files under `examples/`. Keep personal projects and data elsewhere.

## Where to make changes

| Area | Modules |
| --- | --- |
| Controls and project validation | `app.js`, `project.js`, `index.html`, `style.css` |
| Import and aggregation | `data.js`, `xlsx.js`, `stats.js` |
| Chart layout and language | `plot.js`, `labels.js`, `distributions.js`, `preview.js` |
| Experimental diagrams | `design.js`, `design.css` |
| Signal detection and model estimates | `expert.js` |
| Panel composition and styles | `studio.js`, `journals.js` |
| File formats | `export.js`, `word.js`, `slides.js`, `tiff.js` |

For changes to the Chinese preview, check that a temporary correction changes the visible figure, and that printing, exporting and reopening a saved project still use the selected English or Japanese text.

For changes to an estimator, document its assumptions and add a regression test with a known result. Preserve visible warnings for simulated data, hypothetical predictions, missing translations and problematic inputs. Keep the standalone editor offline.

Contributions must be compatible with the [GPL-3.0-only license](LICENSE).
