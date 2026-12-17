// Fastest Nested JSON Flattener to Dotted CSV (Node 22).
// Reads the single /input/<id>.in file, writes /output/<id>.out.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const inDirPath = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outDirPath = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const inDir = readdirSync(inDirPath);
let inFile = null;
for (let i = 0; i < inDir.length; i++) if (inDir[i].endsWith('.in')) { inFile = inDir[i]; break; }
const id = inFile.slice(0, -3);
const rows = JSON.parse(readFileSync(join(inDirPath, inFile), 'utf8'));

const isPlain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

const colIndex = new Map();
const cols = [];
function getCol(name) {
  let i = colIndex.get(name);
  if (i === undefined) { i = cols.length; colIndex.set(name, i); cols.push(name); }
  return i;
}

// Flatten one row into parallel arrays idxs[]/vals[].
const allIdx = [];
const allVal = [];
const scratch = { idxs: [], vals: [] };

function flatten(obj, prefix, idxs, vals) {
  for (const k in obj) {
    const v = obj[k];
    if (isPlain(v)) {
      flatten(v, prefix ? prefix + '.' + k : k, idxs, vals);
    } else {
      const i = getCol(prefix ? prefix + '.' + k : k);
      let t;
      if (v === null) t = '';
      else if (typeof v === 'string') t = v;
      else if (Array.isArray(v)) t = JSON.stringify(v);
      else t = v === true ? 'true' : v === false ? 'false' : String(v);
      idxs.push(i); vals.push(t);
    }
  }
}

for (let r = 0; r < rows.length; r++) {
  const row = rows[r];
  const idxs = [], vals = [];
  if (isPlain(row)) flatten(row, '', idxs, vals);
  allIdx.push(idxs);
  allVal.push(vals);
}

// Sort columns by UTF-16 code units (default sort).
cols.sort();
const nCols = cols.length;
// old position -> new position
const order = new Array(nCols);
for (let i = 0; i < nCols; i++) order[colIndex.get(cols[i])] = i;

// Quote only when the field holds , " LF or CR.
const NEEDS = /["\n\r,]/;
function cell(t) {
  return NEEDS.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
}

const outParts = new Array(rows.length + 1);
// header
let header = '';
if (nCols > 0) {
  const hs = new Array(nCols);
  for (let i = 0; i < nCols; i++) hs[i] = cell(cols[i]);
  header = hs.join(',');
}
outParts[0] = header + '\n';

const emptyCells = new Array(nCols).fill('');
for (let r = 0; r < rows.length; r++) {
  const idxs = allIdx[r], vals = allVal[r];
  let line;
  if (nCols === 0) {
    line = '';
  } else {
    const cells = emptyCells.slice();
    for (let j = 0; j < idxs.length; j++) cells[order[idxs[j]]] = cell(vals[j]);
    line = cells.join(',');
  }
  outParts[r + 1] = line + '\n';
}

writeFileSync(`${outDirPath}/${id}.out`, outParts.join(''));
