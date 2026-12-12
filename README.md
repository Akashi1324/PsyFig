# PsyFig

Make figures and tables for experimental psychology in a single offline HTML file. Plan an experiment, inspect participant-level results, and switch between an English manuscript figure and a Japanese conference slide without rebuilding the plot.

**[Download PsyFig.html](https://github.com/Akashi1324/PsyFig/raw/refs/heads/main/PsyFig.html)** · [Japanese preview](examples/Recognition-DEMO-ja.svg) · [Editable demo project](examples/Recognition-DEMO.psyfig.json)

![Two panels of simulated recognition results. The first compares hit and false alarm rates across three conditions. The second shows sensitivity and response criterion with intervals.](examples/Recognition-DEMO-en.svg)

*Simulated data. Both panels use the same 16 participants. The left panel shows observed rates. The right panel shows sensitivity (d′) and response criterion (c) after a loglinear correction.*

## Try it in a minute

1. Save [PsyFig.html](PsyFig.html) to your computer. If GitHub shows the source, click **Download raw file**. Keep the `.html` extension.
2. Open the file in a current desktop browser. You can disconnect from the internet. No account, package manager or local server is needed.
3. Choose **New → Recognition in two panels**. Switch between **Journal** and **Slides**, then try **日本語**.
4. Choose **Figure → Check values** to inspect the estimates. Use **Export** to share a figure or **Save project** to keep an editable copy.

The interface is in English. Built-in examples have English and Japanese labels. For your own data, use **Edit labels** to supply or confirm translations. PsyFig flags missing labels before exporting. It does not send your text to a translation service.

## Read in Chinese, publish in English or Japanese

English is the default output. **EN** and **日本語** select the language for the figure, table, caption, slide and print layout. Opening a saved project restores its language.

Choose **Chinese preview** to read titles, axis labels, legends, tables and notes in Simplified Chinese. Try it on the two-panel recognition example. The small bar above the figure shows which language you will export. Turn the preview off to check line breaks and spacing in the publication language.

- Translation runs offline using a built-in glossary and caption templates. Unknown phrases keep their original wording. Check the meaning of study-specific terms.
- **Edit preview terms** changes matching text in the current tab until you reload or close it. Preview edits stay out of saved projects, panel snapshots and exports.
- Use **Edit labels** or the diagram editor for publication wording. Imported labels containing Han characters or kana require an explicit English entry before English figure export. A Chinese preview cannot fill a missing publication label.
- Source and summary CSVs retain their original data values and identifiers.

## Bring your own data

Select **Import data**. Choose a data type and paste the following rows, or open a UTF-8 CSV, TSV or Excel `.xlsx` file.

```csv
participant_id,condition,score
P01,pre,4
P01,post,6
P02,pre,3
P02,post,4
P03,pre,5
P03,post,5
```

For this small example, map the three columns to **Participant**, **Condition** and **Measure**. Select **Within subjects** and **Paired**. Each line connects the same person across measurements. This is a format example, too small for substantive conclusions.

For trial-level data, give each participant a stable anonymous ID across the entire study. Keep repeated trials in separate rows. In Excel, paste formulas as values before loading the workbook. Check the selected sheet, column assignments, filters and counts before exporting.

| What you want to show | What to supply |
| --- | --- |
| Procedure, timing or predictions | Enter steps and branches, durations in milliseconds or hypothetical values. Model blank screens as separate events. |
| Mean intervals, paired changes, box plots or rainclouds | One measurement per trial or one mean per participant and condition. |
| Correlations | Two numeric columns for each person, with an optional group column. Each person contributes one pair of means. |
| Signal detection | Counts named `hit`, `miss`, `false_alarm`, `correct_rejection` or trial-level `signal` and `response`. Include `participant_id` for participant means. |
| Mixed-effects results | Supply estimates from an already fitted model. Try `term,estimate,lower,upper`. Check the scale, interval type and prediction target. |

## Try a planned contrast

Choose **New → Planned contrasts · 2 × 2**. The simulated study measures 32 people before and after a task in two modalities. The lines show the four cell means. The estimates below them answer a different question. How much does the change from pretest to posttest depend on modality?

![Simulated changes by modality with the estimated interaction and two simple effects](examples/Contrasts-DEMO-en.svg)

[Japanese slide](examples/Contrasts-DEMO-ja.svg) · [Example analysis plan without observations](examples/Contrasts-DEMO.psyfig-plan.json)

1. For your own data, select **Trials or participant means**. Use an anonymous ID unique across the study. Map factor A to time, factor B to modality and the measure to score. Select **Within subjects** and **Contrasts**. Each person needs all four cells after filtering. A mismatch stops the calculation, even when cell sizes agree.
2. Check the two subtraction directions. In the demo, the visual change is 11.84375 and the auditory change is 3.96875. Their difference is 7.875. PsyFig calculates this difference within each person before averaging. Choose **Swap** for either factor to reverse its sign. Expand the strip above the figure to check the four means.
3. Select **Show** for four simple effects, two equally weighted main effects, all seven estimates or a weighted contrast. Custom weights must sum to zero and cannot all be zero. Read the cell names next to each weight. With the initial order, weights of −1, +1, +1, −1 apply to visual pre, visual post, auditory pre and auditory post.
4. Open **Check values** for coefficients, sample size, standard error and interval endpoints. Binary contrasts are in percentage points. Intervals use participants as the sampling unit and are unadjusted for multiple comparisons. A line crossing or a pair of overlapping cell intervals cannot establish an interaction.

This tool directly supports complete, fully repeated 2 × 2 designs. For incomplete cells, mixed designs, item effects or adjusted comparisons, fit an appropriate model elsewhere and import its contrast estimates and bounds. For examples of comparisons of simple effects, see the [emmeans interaction guide](https://rvlenth.github.io/emmeans/articles/interactions.html).

## Check and reuse an analysis

- **Before plotting**, review what a response of 1 represents, the retained trial type, validity flag and number of usable observations. An overall yes rate can include several trial types. Use a filter for the specific rate you want. The six import modes offer example CSVs. Keep the downloaded filename to preserve the simulation marker.
- **For response times**, choose a filter value for correct trials or use a validity flag. Enter inclusive limits in the original units. Choose a mean, median, 10% trimmed mean (round down separately at each end) or geometric mean (positive values only) within each person and cell. The final summary weights each person equally. The details strip and summary CSV record exclusions. Source rows remain intact.
- **For uncertainty**, the default is a participant t interval. The percentile bootstrap resamples participants or their paired contrasts using a fixed seed. It uses 2,000 draws up to 1,000 people, 1,000 up to 10,000 and 500 above that. Wilson intervals require a single independent binary observation per participant. Check independence yourself. Out-of-range intervals trigger a warning and retain their endpoints.
- **For signal detection**, expand the diagnostics to inspect trials per cell, extreme rates, raw and corrected values, and unavailable estimates. The individual detail view lists up to 500 units, prioritizing missing information. Calculations use all rows that pass the filters. When reopening a PsyFig signal detection summary CSV, choose **Keep estimates** to preserve the original method. Recalculating pooled counts can change d′ and c. Totals cannot reconstruct personal estimates. Reopen the project to edit the source analysis.
- **For another dataset**, choose **Analysis plan → Save settings**. Import compatible data and choose **Apply plan**. A plan carries mappings, order, filters, labels and contrast directions. Review these fields before sharing. The plan omits observation rows, titles, notes and panels. Check the current caption after applying it. The two-panel example asks before replacing existing panels.

## What the numbers mean

- **Raw observations.** By default PsyFig computes a mean for each person in each condition and weights participants equally. Default intervals around condition means use the t distribution across participants. For a paired contrast, it first subtracts within each person. Separate intervals around two means do not test the difference between them.
- **Distributions and relationships.** Rainclouds omit the density for a constant measure or fewer than three participants. Scatterplots report Pearson correlations and least-squares fits within groups. They describe between-person associations.
- **Yes/no decisions.** Code the actual response, even on incorrect trials. The default correction adds 0.5 to each of the four counts before computing d′ and c. Displayed hit and false alarm rates stay uncorrected. Averaging individual indices and pooling trials answer different questions. A single criterion yields an operating point, insufficient for an empirical ROC curve or AUC. See [Hautus (1995)](https://doi.org/10.3758/BF03203619) and [Stanislaw & Todorov (1999)](https://doi.org/10.3758/BF03207704).
- **Model estimates.** Fit the model in your analysis software. PsyFig plots supplied fixed effects, predictions and random deviations on the selected scale. It cannot validate your model assumptions or infer which covariates were held constant.

## Prepare a submission or talk

Use **Add to panels** to capture a snapshot. Open **Panels** to arrange up to four figures or copy a figure from a saved project. Choose **Update panel** after editing a snapshot.

| Destination | Export |
| --- | --- |
| Manuscript | Vector SVG, or PNG and LZW-compressed TIFF at 300 or 600 dpi. The figure title and caption can be exported separately. |
| Editable table | Word `.docx` from Table view |
| Talk | PowerPoint `.pptx` with editable shapes in a 16∶9 layout |
| Recheck the analysis | Summary CSV, source CSV or a local `.psyfig.json` project |

**Styles** saves named presets for size, precision, color, grid lines and output preferences. Download a `.psyfig-style.json` file to move a style between browsers. Presets are starting points. Check the current [APA figure guidance](https://apastyle.apa.org/style-grammar-guidelines/tables-figures/figures), [Memory & Cognition](https://link.springer.com/journal/13421/submission-guidelines), [Behavior Research Methods](https://link.springer.com/journal/13428/submission-guidelines) or [PLOS ONE](https://journals.plos.org/plosone/s/figures) instructions for the final submission. Inspect font substitution and wrapping in your target software, especially for Japanese text.

## Privacy

PsyFig processes files in your browser. The standalone app has no analytics, remote scripts or upload service. Journal links open external websites only when you follow them.

**A saved project includes all imported columns in the current figure and every saved panel.** Hidden spreadsheet rows and columns can also be included. Remove identifiers and sensitive columns before import. Check captions, plotted labels, filenames and exported data before sharing. Keep private datasets outside this repository. Only use simulated values in public bug reports.

## Development

Run `python3 build.py` to rebuild the standalone file. Run `node make-examples.js` to regenerate the simulated examples and `node --test test-*.js` to check the calculations and generated outputs. See [Contributing](CONTRIBUTING.md) for the local workflow.

## License

PsyFig is free software under the [GNU General Public License, version 3 only](LICENSE) (GPL-3.0-only).
