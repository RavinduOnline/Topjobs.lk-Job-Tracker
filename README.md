# Topjobs Scraper API

A simple Node.js app that scrapes Topjobs.lk functional area job pages and exposes them via a local API.

## Features

- `GET /api/jobs?fa=SDQ&jst=OPEN`
- Parses Topjobs HTML and returns JSON job records
- Includes job title, employer, description, dates, town, and detail URL
- Static web page at `/` to browse results

## Install

```bash
npm install
```

## Run

```bash
npm start
```

Then open `http://localhost:3000` in your browser.

## Example API

```bash
curl 'http://localhost:3000/api/jobs?fa=SDQ&jst=OPEN'
```

## Notes

The scraper uses a browser-like User-Agent header so Topjobs returns the same page content it serves to web browsers.
