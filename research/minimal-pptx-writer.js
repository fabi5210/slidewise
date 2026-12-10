/* minimal-pptx-writer.js  --  classic script, needs global JSZip (cdnjs jszip@3.10.1 jszip.min.js).
 * Usage:
 *   const blob = await PptxWriter.build(deck);          // deck = JSON model, see bottom of file
 *   saveAs / <a download> the blob  (type application/vnd.openxmlformats-officedocument.presentationml.presentation)
 * Units in the JSON model are POINTS (1pt = 12700 EMU). 960 x 540 pt = 13.333in x 7.5in (16:9).
 * Every part below is the *minimum* that PowerPoint opens without a repair prompt (verified structure matches
 * what PptxGenJS / python-pptx default templates emit).
 */
(function (root) {
  'use strict';
  var NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  var NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
  var REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  var HDR = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  var EMU = 12700;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function emu(pt) { return Math.round(pt * EMU); }
  function rels(list) {
    return HDR + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      list.map(function (r) { return '<Relationship Id="' + r[0] + '" Type="' + (r[1].indexOf('http') === 0 ? r[1] : REL + r[1]) + '" Target="' + r[2] + '"' + (r[3] ? ' TargetMode="' + r[3] + '"' : '') + '/>'; }).join('') +
      '</Relationships>';
  }

  /* ---------- static parts ---------- */
  function contentTypes(nSlides, nLayouts, notesIdx, imgExts) {
    var o = HDR + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>';
    var mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', bmp: 'image/bmp' };
    Object.keys(imgExts).forEach(function (e) { o += '<Default Extension="' + e + '" ContentType="' + mime[e] + '"/>'; });
    o += '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
      '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>';
    for (var l = 1; l <= nLayouts; l++) o += '<Override PartName="/ppt/slideLayouts/slideLayout' + l + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>';
    for (var s = 1; s <= nSlides; s++) o += '<Override PartName="/ppt/slides/slide' + s + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>';
    notesIdx.forEach(function (n) { o += '<Override PartName="/ppt/notesSlides/notesSlide' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>'; });
    o += '<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>' +
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      '<Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      '<Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>' +
      '<Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>' +
      '<Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';
    return o;
  }

  var ROOT_RELS = rels([
    ['rId1', 'officeDocument', 'ppt/presentation.xml'],
    ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'],
    ['rId3', 'extended-properties', 'docProps/app.xml']
  ]);

  function core(title, author) {
    var now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    return HDR + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + esc(title) + '</dc:title><dc:creator>' + esc(author) + '</dc:creator><cp:lastModifiedBy>' + esc(author) + '</cp:lastModifiedBy>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified></cp:coreProperties>';
  }
  function app(n) {
    return HDR + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<TotalTime>0</TotalTime><Application>Microsoft Office PowerPoint</Application><PresentationFormat>Widescreen</PresentationFormat><Slides>' + n + '</Slides><Notes>0</Notes><HiddenSlides>0</HiddenSlides></Properties>';
  }

  var PRES_PROPS = HDR + '<p:presentationPr xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '"/>';
  var VIEW_PROPS = HDR + '<p:viewPr xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '"><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:slideViewPr><p:cSldViewPr><p:cViewPr varScale="1"><p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr><p:guideLst/></p:cSldViewPr></p:slideViewPr><p:notesTextViewPr><p:cViewPr><p:scale><a:sx n="1" d="1"/><a:sy n="1" d="1"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:notesTextViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>';
  var TABLE_STYLES = HDR + '<a:tblStyleLst xmlns:a="' + NS_A + '" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>';

  function theme(name, c) {
    c = c || {};
    var col = function (tag, hex) { return '<a:' + tag + '><a:srgbClr val="' + hex + '"/></a:' + tag + '>'; };
    return HDR + '<a:theme xmlns:a="' + NS_A + '" name="' + esc(name) + '"><a:themeElements>' +
      '<a:clrScheme name="' + esc(name) + '"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
      col('dk2', c.dk2 || '44546A') + col('lt2', c.lt2 || 'E7E6E6') + col('accent1', c.accent1 || '4472C4') + col('accent2', c.accent2 || 'ED7D31') +
      col('accent3', c.accent3 || 'A5A5A5') + col('accent4', c.accent4 || 'FFC000') + col('accent5', c.accent5 || '5B9BD5') + col('accent6', c.accent6 || '70AD47') +
      col('hlink', c.hlink || '0563C1') + col('folHlink', c.folHlink || '954F72') + '</a:clrScheme>' +
      '<a:fontScheme name="' + esc(name) + '"><a:majorFont><a:latin typeface="' + esc(c.major || 'Calibri Light') + '"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>' +
      '<a:minorFont><a:latin typeface="' + esc(c.minor || 'Calibri') + '"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
      '<a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' +
      '<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:lumMod val="110000"/><a:satMod val="105000"/><a:tint val="67000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:lumMod val="105000"/><a:satMod val="103000"/><a:tint val="73000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:lumMod val="105000"/><a:satMod val="109000"/><a:tint val="81000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill>' +
      '<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:satMod val="103000"/><a:lumMod val="102000"/><a:tint val="94000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:satMod val="110000"/><a:lumMod val="100000"/><a:shade val="100000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:lumMod val="99000"/><a:satMod val="120000"/><a:shade val="78000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill></a:fillStyleLst>' +
      '<a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>' +
      '<a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>' +
      '<a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln></a:lnStyleLst>' +
      '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="63000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst>' +
      '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/><a:satMod val="170000"/></a:schemeClr></a:solidFill>' +
      '<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="93000"/><a:satMod val="150000"/><a:shade val="98000"/><a:lumMod val="102000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:shade val="63000"/><a:satMod val="120000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill></a:bgFillStyleLst></a:fmtScheme>' +
      '</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
  }

  var GRP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  function ph(id, name, type, idx, x, y, cx, cy, extra, body) {
    return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + name + '"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph' + (type ? ' type="' + type + '"' : '') + (idx != null ? ' idx="' + idx + '"' : '') + (extra || '') + '/></p:nvPr></p:nvSpPr>' +
      '<p:spPr>' + (x != null ? '<a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' : '') + '</p:spPr>' + (body || '') + '</p:sp>';
  }
  function lvlStyle(n, marL, indent, sz, bu) {
    return '<a:lvl' + n + 'pPr marL="' + marL + '" indent="' + indent + '" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:spcBef><a:spcPts val="1000"/></a:spcBef>' +
      (bu ? '<a:buFont typeface="Arial"/><a:buChar char="&#8226;"/>' : '<a:buNone/>') +
      '<a:defRPr sz="' + sz + '" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl' + n + 'pPr>';
  }

  var MASTER = HDR + '<p:sldMaster xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '"><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + GRP +
    ph(2, 'Title Placeholder 1', 'title', null, 838200, 365125, 10515600, 1325563, '', '<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master title style</a:t></a:r></a:p></p:txBody>') +
    ph(3, 'Text Placeholder 2', 'body', 1, 838200, 1825625, 10515600, 4351338, '', '<p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr lvl="0"/><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master text styles</a:t></a:r></a:p></p:txBody>') +
    '</p:spTree></p:cSld>' +
    '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId2"/><p:sldLayoutId id="2147483651" r:id="rId3"/></p:sldLayoutIdLst>' +
    '<p:txStyles><p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/><a:defRPr sz="4400" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/><a:ea typeface="+mj-ea"/><a:cs typeface="+mj-cs"/></a:defRPr></a:lvl1pPr></p:titleStyle>' +
    '<p:bodyStyle>' + lvlStyle(1, 228600, -228600, 2800, 1) + lvlStyle(2, 685800, -228600, 2400, 1) + lvlStyle(3, 1143000, -228600, 2000, 1) + lvlStyle(4, 1600200, -228600, 1800, 1) + lvlStyle(5, 2057400, -228600, 1800, 1) + '</p:bodyStyle>' +
    '<p:otherStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr>' + lvlStyle(1, 0, 0, 1800, 0).replace('<a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:spcBef><a:spcPts val="1000"/></a:spcBef>', '') + '</p:otherStyle></p:txStyles></p:sldMaster>';
  var MASTER_RELS = rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'slideLayout', '../slideLayouts/slideLayout2.xml'], ['rId3', 'slideLayout', '../slideLayouts/slideLayout3.xml'], ['rId4', 'theme', '../theme/theme1.xml']]);

  function layout(name, type, shapes) {
    return HDR + '<p:sldLayout xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '" type="' + type + '" preserve="1"><p:cSld name="' + name + '"><p:spTree>' + GRP + shapes + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
  }
  var TB = function (t) { return '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>' + t + '</a:t></a:r></a:p></p:txBody>'; };
  var LAYOUTS = [
    layout('Title Slide', 'title',
      ph(2, 'Title 1', 'ctrTitle', null, 1524000, 1122363, 9144000, 2387600, '', '<p:txBody><a:bodyPr anchor="b"/><a:lstStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="6000"/></a:lvl1pPr></a:lstStyle><a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master title style</a:t></a:r></a:p></p:txBody>') +
      ph(3, 'Subtitle 2', 'subTitle', 1, 1524000, 3602038, 9144000, 1655762, '', '<p:txBody><a:bodyPr/><a:lstStyle><a:lvl1pPr marL="0" indent="0" algn="ctr"><a:buNone/><a:defRPr sz="2400"/></a:lvl1pPr></a:lstStyle><a:p><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master subtitle style</a:t></a:r></a:p></p:txBody>')),
    layout('Title and Content', 'obj',
      ph(2, 'Title 1', 'title', null, null, null, null, null, '', TB('Click to edit Master title style')) +
      ph(3, 'Content Placeholder 2', null, 1, null, null, null, null, '', TB('Click to edit Master text styles'))),
    layout('Blank', 'blank', '')
  ];
  var LAYOUT_RELS = rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]);

  var NOTES_MASTER = HDR + '<p:notesMaster xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '"><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + GRP +
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr></p:sp>' +
    '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:pPr lvl="0"/><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master text styles</a:t></a:r></a:p></p:txBody></p:sp>' +
    '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
    '<p:notesStyle><a:lvl1pPr marL="0" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:defRPr sz="1200" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>';
  var NOTES_MASTER_RELS = rels([['rId1', 'theme', '../theme/theme2.xml']]);

  function notesSlide(text) {
    return HDR + '<p:notes xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '"><p:cSld><p:spTree>' + GRP +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>' +
      String(text).split(/\r?\n/).map(function (l) { return '<a:p><a:r><a:rPr lang="en-US"/><a:t>' + esc(l) + '</a:t></a:r></a:p>'; }).join('') + '</p:txBody></p:sp>' +
      '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>';
  }

  /* ---------- colour / fill / line / text helpers ---------- */
  function clr(c) {            // 'FF0000' | '#ff0000' | {scheme:'accent1', lumMod:75000, lumOff:0, alpha:50000, tint, shade}
    if (typeof c === 'string') return '<a:srgbClr val="' + c.replace('#', '').toUpperCase() + '"/>';
    var tag = c.scheme ? 'schemeClr' : 'srgbClr', v = c.scheme || c.hex.replace('#', '').toUpperCase(), kids = '';
    ['lumMod', 'lumOff', 'tint', 'shade', 'satMod', 'alpha'].forEach(function (k) { if (c[k] != null) kids += '<a:' + k + ' val="' + c[k] + '"/>'; });
    return '<a:' + tag + ' val="' + v + '">' + kids + '</a:' + tag + '>';
  }
  function fillXml(f, rid) {
    if (!f || f.type === 'none') return '<a:noFill/>';
    if (f.type === 'solid') return '<a:solidFill>' + clr(f.color) + '</a:solidFill>';
    if (f.type === 'gradient') return '<a:gradFill rotWithShape="1"><a:gsLst>' + f.stops.map(function (s) { return '<a:gs pos="' + Math.round(s.pos * 1000) + '">' + clr(s.color) + '</a:gs>'; }).join('') + '</a:gsLst>' +
      (f.kind === 'radial' ? '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>' : '<a:lin ang="' + Math.round((f.angle || 0) * 60000) + '" scaled="0"/>') + '</a:gradFill>';
    if (f.type === 'pattern') return '<a:pattFill prst="' + f.prst + '"><a:fgClr>' + clr(f.fg) + '</a:fgClr><a:bgClr>' + clr(f.bg) + '</a:bgClr></a:pattFill>';
    if (f.type === 'picture') return '<a:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></a:blipFill>';
    return '';
  }
  function lnXml(l) {
    if (!l) return '';
    if (l.none) return '<a:ln><a:noFill/></a:ln>';
    return '<a:ln w="' + emu(l.w || 1) + '"' + (l.cap ? ' cap="' + l.cap + '"' : '') + '>' + fillXml(l.fill || { type: 'solid', color: l.color || '000000' }) +
      (l.dash ? '<a:prstDash val="' + l.dash + '"/>' : '') + (l.join === 'round' ? '<a:round/>' : l.join === 'bevel' ? '<a:bevel/>' : '') +
      (l.head ? '<a:headEnd type="' + l.head + '" w="med" len="med"/>' : '') + (l.tail ? '<a:tailEnd type="' + l.tail + '" w="med" len="med"/>' : '') + '</a:ln>';
  }
  function effXml(e) {
    if (!e) return '';
    var o = '<a:effectLst>';
    if (e.shadow) o += '<a:outerShdw blurRad="' + emu(e.shadow.blur || 4) + '" dist="' + emu(e.shadow.dist || 3) + '" dir="' + Math.round((e.shadow.dir || 45) * 60000) + '" algn="tl" rotWithShape="0">' + clr(e.shadow.color || { hex: '000000', alpha: 40000 }) + '</a:outerShdw>';
    if (e.glow) o += '<a:glow rad="' + emu(e.glow.rad) + '">' + clr(e.glow.color) + '</a:glow>';
    if (e.reflection) o += '<a:reflection blurRad="6350" stA="50000" endA="300" endPos="90000" dir="5400000" sy="-100000" algn="bl" rotWithShape="0"/>';
    if (e.softEdge) o += '<a:softEdge rad="' + emu(e.softEdge) + '"/>';
    return o + '</a:effectLst>';
  }
  function runXml(r) {
    var a = ' lang="en-US"' + (r.sz ? ' sz="' + Math.round(r.sz * 100) + '"' : '') + (r.b ? ' b="1"' : '') + (r.i ? ' i="1"' : '') + (r.u ? ' u="sng"' : '') + (r.strike ? ' strike="sngStrike"' : '') + (r.baseline ? ' baseline="' + r.baseline + '"' : '') + ' dirty="0"';
    var k = (r.color ? '<a:solidFill>' + clr(r.color) + '</a:solidFill>' : '') + (r.font ? '<a:latin typeface="' + esc(r.font) + '"/>' : '') + (r.link ? '<a:hlinkClick r:id="' + r.link + '"/>' : '');
    return '<a:r><a:rPr' + a + (k ? '>' + k + '</a:rPr>' : '/>') + '<a:t>' + esc(r.t) + '</a:t></a:r>';
  }
  function paraXml(p) {
    var a = (p.algn ? ' algn="' + p.algn + '"' : '') + (p.lvl ? ' lvl="' + p.lvl + '"' : '') + (p.marL != null ? ' marL="' + emu(p.marL) + '"' : '') + (p.indent != null ? ' indent="' + emu(p.indent) + '"' : '');
    var k = (p.lnSpc ? '<a:lnSpc><a:spcPct val="' + Math.round(p.lnSpc * 100000) + '"/></a:lnSpc>' : '') + (p.spcBef != null ? '<a:spcBef><a:spcPts val="' + Math.round(p.spcBef * 100) + '"/></a:spcBef>' : '') +
      (p.spcAft != null ? '<a:spcAft><a:spcPts val="' + Math.round(p.spcAft * 100) + '"/></a:spcAft>' : '') +
      (p.bullet === 'char' ? '<a:buFont typeface="Arial"/><a:buChar char="' + esc(p.char || '•') + '"/>' : p.bullet === 'num' ? '<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/>' : p.bullet === 'none' ? '<a:buNone/>' : '');
    var runs = (p.runs || []).map(runXml).join('');
    return '<a:p>' + (a || k ? '<a:pPr' + a + (k ? '>' + k + '</a:pPr>' : '/>') : '') + runs + '<a:endParaRPr lang="en-US" dirty="0"/></a:p>';
  }
  function txBody(t, isPh) {
    t = t || { paras: [{ runs: [] }] };
    var bp = '<a:bodyPr wrap="' + (t.wrap === false ? 'none' : 'square') + '" rtlCol="0"' + (t.anchor ? ' anchor="' + t.anchor + '"' : '') + (t.ins ? ' lIns="' + emu(t.ins[0]) + '" tIns="' + emu(t.ins[1]) + '" rIns="' + emu(t.ins[2]) + '" bIns="' + emu(t.ins[3]) + '"' : '') + '>' +
      (t.autofit === 'shape' ? '<a:spAutoFit/>' : t.autofit === 'norm' ? '<a:normAutofit/>' : '<a:noAutofit/>') + '</a:bodyPr>';
    return '<p:txBody>' + (isPh ? '<a:bodyPr/>' : bp) + '<a:lstStyle/>' + t.paras.map(paraXml).join('') + '</p:txBody>';
  }
  function xfrm(e, tag) {
    return '<a:' + (tag || 'xfrm') + (e.rot ? ' rot="' + Math.round(e.rot * 60000) + '"' : '') + (e.flipH ? ' flipH="1"' : '') + (e.flipV ? ' flipV="1"' : '') + '><a:off x="' + emu(e.x) + '" y="' + emu(e.y) + '"/><a:ext cx="' + emu(e.w) + '" cy="' + emu(e.h) + '"/></a:' + (tag || 'xfrm') + '>';
  }
  function geomXml(e) {
    if (e.custPath) return '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst>' + e.custPath + '</a:pathLst></a:custGeom>';
    var av = ''; var adj = e.adj || {};
    Object.keys(adj).forEach(function (k) { av += '<a:gd name="' + k + '" fmla="val ' + Math.round(adj[k]) + '"/>'; });
    return '<a:prstGeom prst="' + (e.geom || 'rect') + '"><a:avLst>' + av + '</a:avLst></a:prstGeom>';
  }

  /* ---------- slide ---------- */
  function slideXml(s, ctx) {
    var id = 1, body = '';
    function nid() { return ++id; }
    (s.elements || []).forEach(function (e) {
      var i = nid(), nm = esc(e.name || (e.type + ' ' + i));
      if (e.type === 'shape' || e.type === 'text') {
        var isPh = !!e.placeholder;
        body += '<p:sp><p:nvSpPr><p:cNvPr id="' + i + '" name="' + nm + '"' + (e.alt ? ' descr="' + esc(e.alt) + '"' : '') + '/><p:cNvSpPr' + (e.type === 'text' ? ' txBox="1"' : '') + (isPh ? '><a:spLocks noGrp="1"/></p:cNvSpPr>' : '/>') +
          '<p:nvPr>' + (isPh ? '<p:ph' + (e.placeholder.type ? ' type="' + e.placeholder.type + '"' : '') + (e.placeholder.idx != null ? ' idx="' + e.placeholder.idx + '"' : '') + '/>' : '') + '</p:nvPr></p:nvSpPr>' +
          '<p:spPr>' + (e.w != null ? xfrm(e) : '') + (isPh && !e.geom ? '' : geomXml(e)) + (e.type === 'text' && !e.fill ? '<a:noFill/>' : (e.fill ? fillXml(e.fill) : '')) + lnXml(e.line) + effXml(e.effects) + '</p:spPr>' + txBody(e.text, isPh) + '</p:sp>';
      } else if (e.type === 'image') {
        var rid = ctx.addImage(e.media);
        var crop = e.crop ? '<a:srcRect l="' + Math.round(e.crop.l * 1000) + '" t="' + Math.round(e.crop.t * 1000) + '" r="' + Math.round(e.crop.r * 1000) + '" b="' + Math.round(e.crop.b * 1000) + '"/>' : '';
        body += '<p:pic><p:nvPicPr><p:cNvPr id="' + i + '" name="' + nm + '" descr="' + esc(e.alt || '') + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>' +
          '<p:blipFill><a:blip r:embed="' + rid + '"/>' + crop + '<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + xfrm(e) + geomXml(e) + lnXml(e.line) + effXml(e.effects) + '</p:spPr></p:pic>';
      } else if (e.type === 'line') {
        body += '<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="' + i + '" name="' + nm + '"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>' + xfrm(e) + '<a:prstGeom prst="' + (e.geom || 'line') + '"><a:avLst/></a:prstGeom>' + lnXml(e.line || { w: 1 }) + '</p:spPr></p:cxnSp>';
      } else if (e.type === 'table') {
        var cw = e.cols.map(emu), tw = cw.reduce(function (a, b) { return a + b; }, 0), rh = emu(e.rowH || 28);
        body += '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + i + '" name="' + nm + '"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' +
          '<p:xfrm><a:off x="' + emu(e.x) + '" y="' + emu(e.y) + '"/><a:ext cx="' + tw + '" cy="' + rh * e.rows.length + '"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl>' +
          '<a:tblPr firstRow="1" bandRow="1"><a:tableStyleId>{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}</a:tableStyleId></a:tblPr><a:tblGrid>' + cw.map(function (w) { return '<a:gridCol w="' + w + '"/>'; }).join('') + '</a:tblGrid>' +
          e.rows.map(function (row) {
            return '<a:tr h="' + rh + '">' + row.map(function (c) {
              c = typeof c === 'string' ? { t: c } : c;
              return '<a:tc' + (c.colSpan ? ' gridSpan="' + c.colSpan + '"' : '') + (c.hMerge ? ' hMerge="1"' : '') + '><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"' + (c.b ? ' b="1"' : '') + (c.sz ? ' sz="' + c.sz * 100 + '"' : '') + ' dirty="0"/><a:t>' + esc(c.t) + '</a:t></a:r></a:p></a:txBody><a:tcPr>' + (c.fill ? fillXml(c.fill) : '') + '</a:tcPr></a:tc>';
            }).join('') + '</a:tr>';
          }).join('') + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
      }
    });
    var bg = s.bg ? '<p:bg><p:bgPr>' + fillXml(s.bg) + '<a:effectLst/></p:bgPr></p:bg>' : '';
    return HDR + '<p:sld xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '"><p:cSld>' + bg + '<p:spTree>' + GRP + body + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>' + (s.transition || '') + '</p:sld>';
  }

  /* ---------- build ---------- */
  async function build(deck, JSZipCtor) {
    var Z = JSZipCtor || root.JSZip, zip = new Z();
    var slides = deck.slides, n = slides.length, size = deck.size || { w: 960, h: 540 };
    var imgExts = {}, notesIdx = [], mediaN = 0, mediaMap = {};
    // [Content_Types].xml must be written last-known; compute after slides
    var slideFiles = [];
    for (var si = 0; si < n; si++) {
      (function (s, idx) {
        var srels = [['rId1', 'slideLayout', '../slideLayouts/slideLayout' + (s.layout || 3) + '.xml']], rn = 1;
        var ctx = {
          addImage: function (m) {
            var key = m.id || m.name; if (!mediaMap[key]) {
              var ext = (m.ext || 'png').toLowerCase(); imgExts[ext] = 1; mediaN++;
              mediaMap[key] = 'image' + mediaN + '.' + ext;
              zip.file('ppt/media/' + mediaMap[key], m.data, m.dataIsBase64 ? { base64: true } : { binary: true });
            }
            srels.push(['rId' + (++rn), 'image', '../media/' + mediaMap[key]]); return 'rId' + rn;
          }
        };
        var xml = slideXml(s, ctx);
        if (s.notes) { notesIdx.push(idx); srels.push(['rId' + (++rn), 'notesSlide', '../notesSlides/notesSlide' + idx + '.xml']);
          zip.file('ppt/notesSlides/notesSlide' + idx + '.xml', notesSlide(s.notes));
          zip.file('ppt/notesSlides/_rels/notesSlide' + idx + '.xml.rels', rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', '../slides/slide' + idx + '.xml']])); }
        zip.file('ppt/slides/slide' + idx + '.xml', xml);
        zip.file('ppt/slides/_rels/slide' + idx + '.xml.rels', rels(srels));
      })(slides[si], si + 1);
    }
    zip.file('[Content_Types].xml', contentTypes(n, 3, notesIdx, imgExts));
    zip.file('_rels/.rels', ROOT_RELS);
    zip.file('docProps/core.xml', core(deck.title || 'Untitled', deck.author || 'Author'));
    zip.file('docProps/app.xml', app(n));
    var pr = [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml']], sldIds = '';
    for (var i = 1; i <= n; i++) { pr.push(['rId' + (i + 1), 'slide', 'slides/slide' + i + '.xml']); sldIds += '<p:sldId id="' + (255 + i) + '" r:id="rId' + (i + 1) + '"/>'; }
    var base = n + 2;
    pr.push(['rId' + base, 'notesMaster', 'notesMasters/notesMaster1.xml'], ['rId' + (base + 1), 'presProps', 'presProps.xml'], ['rId' + (base + 2), 'viewProps', 'viewProps.xml'], ['rId' + (base + 3), 'theme', 'theme/theme1.xml'], ['rId' + (base + 4), 'tableStyles', 'tableStyles.xml']);
    zip.file('ppt/_rels/presentation.xml.rels', rels(pr));
    zip.file('ppt/presentation.xml', HDR + '<p:presentation xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '" saveSubsetFonts="1">' +
      '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId' + base + '"/></p:notesMasterIdLst>' +
      '<p:sldIdLst>' + sldIds + '</p:sldIdLst><p:sldSz cx="' + emu(size.w) + '" cy="' + emu(size.h) + '"/><p:notesSz cx="6858000" cy="9144000"/>' +
      '<p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr>' + lvlStyle(1, 0, 0, 1800, 0).replace('<a:lnSpc><a:spcPct val="90000"/></a:lnSpc><a:spcBef><a:spcPts val="1000"/></a:spcBef>', '') + '</p:defaultTextStyle></p:presentation>');
    zip.file('ppt/presProps.xml', PRES_PROPS); zip.file('ppt/viewProps.xml', VIEW_PROPS); zip.file('ppt/tableStyles.xml', TABLE_STYLES);
    zip.file('ppt/theme/theme1.xml', theme('Office Theme', deck.theme)); zip.file('ppt/theme/theme2.xml', theme('Office Theme'));
    zip.file('ppt/slideMasters/slideMaster1.xml', MASTER); zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', MASTER_RELS);
    LAYOUTS.forEach(function (l, k) { zip.file('ppt/slideLayouts/slideLayout' + (k + 1) + '.xml', l); zip.file('ppt/slideLayouts/_rels/slideLayout' + (k + 1) + '.xml.rels', LAYOUT_RELS); });
    zip.file('ppt/notesMasters/notesMaster1.xml', NOTES_MASTER); zip.file('ppt/notesMasters/_rels/notesMaster1.xml.rels', NOTES_MASTER_RELS);
    // mimetype ordering: [Content_Types].xml first is conventional; JSZip keeps insertion order, so re-add first
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', compression: 'DEFLATE' });
  }

  root.PptxWriter = { build: build, esc: esc, emu: emu, _parts: { MASTER: MASTER, LAYOUTS: LAYOUTS, theme: theme, slideXml: slideXml, notesSlide: notesSlide, contentTypes: contentTypes, ROOT_RELS: ROOT_RELS } };
})(typeof window !== 'undefined' ? window : globalThis);

/* Example deck JSON (layout 1=Title Slide, 2=Title and Content, 3=Blank):
{ title:'Demo', slides:[
  { layout:1, notes:'Speaker notes line 1\nline 2', elements:[
     {type:'shape', placeholder:{type:'ctrTitle'}, text:{paras:[{runs:[{t:'Hello'}]}]}},
     {type:'shape', placeholder:{type:'subTitle', idx:1}, text:{paras:[{runs:[{t:'World'}]}]}} ]},
  { layout:3, elements:[
     {type:'shape', geom:'roundRect', adj:{adj:25000}, x:100,y:100,w:300,h:120, rot:10, fill:{type:'solid',color:{scheme:'accent1'}}, line:{w:2,color:'FFFFFF'},
      effects:{shadow:{blur:6,dist:4,dir:45}}, text:{anchor:'ctr', paras:[{algn:'ctr', runs:[{t:'Rounded', sz:24, b:true, color:'FFFFFF'}]}]}},
     {type:'table', x:100,y:300,cols:[150,150],rows:[['A','B'],['1','2']]} ]}
]} */
