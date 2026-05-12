# CurvefitLab

CurvefitLab is a static browser app for engineering curve fitting. Paste x-y data from Excel, CSV, TSV, or a spreadsheet, edit it in a spreadsheet-style grid, fit a model, and copy the resulting curve data, parameters, equations, and residuals.

## Features

- Runs locally in the browser with no backend, login, or external API.
- Spreadsheet-style paste and edit workflow using Glide Data Grid.
- Validation for blank, ignored, duplicate, and nonnumeric cells.
- Web Worker based validation and fitting for large datasets.
- MATLAB / matplotlib style publication graph with SVG export.
- Linear, 2nd/3rd order polynomial, exponential, first-order, Gaussian, Lorentzian, and damped oscillation models.
- Copy results as Spreadsheet, CSV, Text, Markdown, Python, and LaTeX.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Test

```bash
npm run test
```

## Deploy

Build the app and upload the generated `dist` directory to any static hosting service.

## License

Apache-2.0
