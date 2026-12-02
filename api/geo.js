/* Tells the page which country the visitor is in, so Ethiopian visitors see birr first and everyone else sees dollars.
   Vercel adds the country to every request (x-vercel-ip-country). Nothing is stored and no outside service is called.
   Returns {country:null} on hosts that do not provide it, and the page then falls back to the visitor's time zone. */
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'private, no-store');
  const h = req.headers || {};
  const c = String(h['x-vercel-ip-country'] || h['cf-ipcountry'] || h['x-country-code'] || '').toUpperCase();
  res.status(200).send(JSON.stringify({ country: /^[A-Z]{2}$/.test(c) ? c : null }));
};
