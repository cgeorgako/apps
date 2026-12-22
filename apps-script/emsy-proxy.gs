/**
 * my_ktima — ενδιάμεσος ΜΟΝΟ ΓΙΑ ΑΝΑΓΝΩΣΗ προς τα Σημεία Υδροληψίας του ΕΜΣΥ (ΥΠΕΝ).
 *
 * Χρειάζεται γιατί το lmt.ypeka.gr σερβίρεται μόνο με http και η εφαρμογή (https)
 * δεν μπορεί να το καλέσει απευθείας από τον browser.
 *
 * Κλήση:  <URL web app>?w=21.33&s=37.79&e=21.37&n=37.81   (μοίρες WGS84)
 * Απάντηση: σημεία σε ΕΓΣΑ87 με ΜΟΝΟ τα τεχνικά πεδία του καταλόγου FIELDS.
 *
 * Δεν προωθεί αυθαίρετες διευθύνσεις ή ερωτήματα. Δεν ζητά αριθμό παροχής ΔΕΗ,
 * σχόλια, ονόματα χρηστών ή κωδικούς ΟΠΕΚΕΠΕ/ΕΔΠΥΥ.
 *
 * Δημοσίευση: Deploy → New deployment → Web app · Execute as: Me · Who has access: Anyone
 */
var SRC = 'http://lmt.ypeka.gr/arcgis/rest/services/EMSIes/Idrolipsies_for_map_symbol_Service/FeatureServer/0';
var FIELDS = ['KWDIKOS_EMSY', 'EIDOS_SY', 'KATHESTWS_XRHSHS', 'IDIOKTHSIAKO_KATHESTWS',
  'BATHOS_GEWTRHSHS', 'STATHMI_HREMIAS', 'DIAMETROS_SWLHNWSHS', 'MESH_PAROXH',
  'DHMOS_KALLIKRATH', 'KOINOTHTA', 'TOPWNYMIO', 'YDATIKO_SYSTHMA', 'HMER_KATAXWRHSHS'];
var MAX_W = 0.25, MAX_H = 0.20, BUF = 0.006, CACHE_SEC = 21600;

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var w = num_(p.w), s = num_(p.s), ee = num_(p.e), n = num_(p.n);
    if (w === null || s === null || ee === null || n === null ||
        w < 19 || ee > 30 || s < 34 || n > 42 || w >= ee || s >= n ||
        ee - w > MAX_W || n - s > MAX_H) return out_({ error: 'bbox' });
    // στρογγυλοποίηση προς τα έξω (καλύτερη χρήση της cache) + περιθώριο για τη διαφορά datum
    w = Math.floor((w - BUF) * 200) / 200;  s = Math.floor((s - BUF) * 200) / 200;
    ee = Math.ceil((ee + BUF) * 200) / 200; n = Math.ceil((n + BUF) * 200) / 200;

    var cache = CacheService.getScriptCache();
    var key = 'emsy1:' + [w, s, ee, n].join(',');
    var hit = cache.get(key);
    if (hit) return text_(hit);

    var url = SRC + '/query?f=json&where=1%3D1'
      + '&geometry=' + encodeURIComponent([w, s, ee, n].join(','))
      + '&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects'
      + '&outFields=' + encodeURIComponent(FIELDS.join(','))
      + '&returnGeometry=true&outSR=2100';
    var d = json_(url);
    if (d.error) return out_({ error: 'source', code: d.error.code });

    var dom = domains_(cache);
    var points = (d.features || []).filter(function (f) { return f.geometry; }).map(function (f) {
      var a = {};
      FIELDS.forEach(function (k) {                       // μόνο τα πεδία του καταλόγου
        var v = f.attributes[k];
        if (v === null || v === undefined || v === '') return;
        a[k] = (dom[k] && dom[k][v] !== undefined) ? dom[k][v] : v;
      });
      return { x: f.geometry.x, y: f.geometry.y, a: a };
    });
    var body = JSON.stringify({ points: points, truncated: !!d.exceededTransferLimit });
    if (body.length < 95000) cache.put(key, body, CACHE_SEC);
    return text_(body);
  } catch (err) {
    console.error(String(err));
    return out_({ error: 'unreachable' });
  }
}

/* Περιγραφές κωδικοποιημένων τιμών (domains) του layer, αν υπάρχουν */
function domains_(cache) {
  var c = cache.get('emsy1:domains');
  if (c) return JSON.parse(c);
  var m = json_(SRC + '?f=json'), out = {};
  (m.fields || []).forEach(function (f) {
    if (FIELDS.indexOf(f.name) < 0 || !f.domain || !f.domain.codedValues) return;
    out[f.name] = {};
    f.domain.codedValues.forEach(function (cv) { out[f.name][cv.code] = cv.name; });
  });
  if (m.fields) cache.put('emsy1:domains', JSON.stringify(out), CACHE_SEC);
  return out;
}
function json_(url) { return JSON.parse(UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText()); }
function num_(v) { var x = Number(v); return (v === undefined || v === '' || !isFinite(x)) ? null : x; }
function out_(o) { return text_(JSON.stringify(o)); }
function text_(s) { return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON); }
