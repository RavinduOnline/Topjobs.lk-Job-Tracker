# Topjobs Job Tracker API

A lightweight Node.js API that fetches Topjobs.lk job listings by functional area code and returns structured JSON data.

## Overview

This project exposes a simple endpoint for retrieving Topjobs job listings by functional area (`fa`) and status (`jst`). It is useful for job seekers and developers who want to track job opportunities, monitor listing changes, and build application tracking workflows using Topjobs.lk data.

## Screenshots

![Topjobs Job Tracker screenshot 1](Screenshot-1.png)

![Topjobs Job Tracker screenshot 2](Screenshot-2.png)

## Features

- `GET /api/jobs?fa=<functionalArea>&jst=<status>`
- Supports Topjobs functional area query parameter `fa`
- Supports job status filter `jst` (`OPEN`, `CLOSED`, `ALL`)
- Optional `opening` filter for `TODAY`, `YESTERDAY`, or `ALL`
- Parses HTML and returns clean JSON job records
- Returns job title, employer, description, opening/closing dates, town, status, and detail URL
- Great starting point for building a job search tracker or application monitor

## Installation

Install dependencies:

```bash
npm install
```

## Running locally

Start the API server:

```bash
npm start
```

Open the browser at:

```text
http://localhost:3000
```

## API Reference

### GET /api/jobs

Fetch job listings by functional area code.

#### Query parameters

- `fa` (required): Topjobs functional area code, for example `SDQ`
- `jst` (optional): job status filter
  - `OPEN` (default)
  - `CLOSED`
  - `ALL`
- `opening` (optional): filter jobs by opening date
  - `TODAY`
  - `YESTERDAY`
  - `ALL` (default)

#### Example request

```bash
curl "http://localhost:3000/api/jobs?fa=SDQ&jst=OPEN"
```

#### Example response

```json
{
  "sourceUrl": "https://www.topjobs.lk/applicant/vacancybyfunctionalarea.jsp?FA=SDQ&jst=OPEN",
  "category": "Software Development OPEN",
  "requestedOpeningFilter": "ALL",
  "jobCount": 2,
  "jobs": [
    {
      "index": "1",
      "ref": "JD-1234",
      "title": "Software Engineer",
      "employer": "Acme Tech",
      "description": "Develop and maintain web applications.",
      "openingDate": "2026-05-12",
      "openingTime": "09:00",
      "closingDate": "2026-06-12",
      "town": "Colombo",
      "status": "OPEN",
      "detailUrl": "https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=...&ac=...&jc=...&ec=...&pg=applicant/vacancybyfunctionalarea.jsp"
    }
  ]
}
```

## Sample development data

A sample response is available in `sample-dev-data.json`.

## Notes

- The API is a scraper-based service and fetches live Topjobs.lk pages.
- The implementation uses a browser-like `User-Agent` header to ensure the page response matches what Topjobs serves to browsers.
- If a required `fa` parameter is missing, the API returns HTTP `400`.

## License

This project is provided under the MIT License. See `LICENSE` for details.
