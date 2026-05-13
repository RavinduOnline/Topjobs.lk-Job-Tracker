const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const BASE_URL = 'https://www.topjobs.lk/applicant/vacancybyfunctionalarea.jsp';

app.use(express.static(path.join(__dirname, 'public')));

function parseJobCategory(rawHtml) {
  const match = rawHtml.match(/document\.getElementById\("jobcat"\)\.innerHTML = "([^"]*)";/);
  if (!match) return null;
  return match[1].replace(/&nbsp;/g, ' ').trim();
}

function determineJobStatus(openingDate, closingDate, requestedStatus) {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const parsedClosing = Date.parse(closingDate);
  if (!Number.isNaN(parsedClosing)) {
    const closeDate = new Date(parsedClosing);
    closeDate.setHours(0, 0, 0, 0);
    return closeDate >= now ? 'OPEN' : 'CLOSED';
  }

  if (requestedStatus === 'ALL') {
    return 'UNKNOWN';
  }

  return requestedStatus;
}

function parseJobDate(rawDate) {
  const trimmed = (rawDate || '').trim();
  if (!trimmed) return { date: null, time: null };

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return { date: null, time: null };
  }

  const timeMatch = trimmed.match(/\b([01]?\d|2[0-3]):[0-5]\d\b/);
  return { date: parsed, time: timeMatch ? timeMatch[0] : null };
}

function matchesOpeningFilter(date, filter) {
  if (!date) return false;
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (filter === 'TODAY') {
    return normalized.getTime() === today.getTime();
  }

  if (filter === 'YESTERDAY') {
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    return normalized.getTime() === yesterday.getTime();
  }

  return true;
}

function buildDetailUrl(params) {
  return `https://www.topjobs.lk/employer/JobAdvertismentServlet?rid=${encodeURIComponent(params.rid)}&ac=${encodeURIComponent(params.ac)}&jc=${encodeURIComponent(params.jc)}&ec=${encodeURIComponent(params.ec)}&pg=applicant/vacancybyfunctionalarea.jsp`;
}

app.get('/api/jobs', async (req, res) => {
  const fa = req.query.fa;
  const rawJst = req.query.jst;
  const rawOpening = req.query.opening;
  const jst = rawJst ? rawJst.toUpperCase() : 'OPEN';
  const openingFilter = rawOpening ? rawOpening.toUpperCase() : 'ALL';
  const requestedStatus = jst;

  if (!fa) {
    return res.status(400).json({ error: 'Missing required query parameter: fa' });
  }

  const queryParts = [`FA=${encodeURIComponent(fa)}`];
  if (jst !== 'ALL') {
    queryParts.push(`jst=${encodeURIComponent(jst)}`);
  }
  const targetUrl = `${BASE_URL}?${queryParts.join('&')}`;

  try {
    const response = await axios.get(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 13_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      },
    });

    const html = response.data;
    const category = parseJobCategory(html) || `${fa} ${jst}`;
    const $ = cheerio.load(html, { decodeEntities: false });
    const jobs = [];

    $('tr[id^="tr"]').each((_, element) => {
      const tr = $(element);
      const onclick = tr.attr('onclick') || '';
      const match = onclick.match(/createAlert\('([^']*)','([^']*)','([^']*)','([^']*)','([^']*)'\)/);
      const params = match
        ? {
            rid: match[1],
            ac: match[2],
            jc: match[3],
            ec: match[4],
            id: match[5],
          }
        : null;

      const tds = tr.find('td');
      if (tds.length < 7) return;

      const title = $(tds[2]).find('h2 span').text().trim() || $(tds[2]).find('h2').text().trim();
      const employer = $(tds[2]).find('h1').text().trim();
      const description = $(tds[3]).text().trim().replace(/\s+/g, ' ');
      const openingDate = $(tds[4]).text().trim();
      const closingDate = $(tds[5]).text().trim();
      const town = $(tds[6]).text().trim();
      const status = determineJobStatus(openingDate, closingDate, requestedStatus);
      const openingDetails = parseJobDate(openingDate);
      const openingTime = openingDetails.time || 'Not available';
      const openingDateObject = openingDetails.date;

      jobs.push({
        index: $(tds[0]).text().trim(),
        ref: $(tds[1]).text().trim(),
        title,
        employer,
        description,
        openingDate,
        openingTime,
        openingDateObject,
        closingDate,
        town,
        status,
        detailUrl: params ? buildDetailUrl(params) : null,
      });
    });

    const filteredJobs = jobs.filter((job) => matchesOpeningFilter(job.openingDateObject, openingFilter));
    const responseJobs = filteredJobs.map(({ openingDateObject, ...rest }) => rest);

    return res.json({
      sourceUrl: targetUrl,
      category,
      requestedOpeningFilter: openingFilter,
      jobCount: responseJobs.length,
      jobs: responseJobs,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Unable to fetch or parse jobs.', detail: error.message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Topjobs API server running on http://localhost:${PORT}`);
});
