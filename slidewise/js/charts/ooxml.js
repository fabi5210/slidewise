/* js/charts/ooxml.js — OWNER: C agent. Minimal DrawingML chart part writer / reader.
   (The PPTX exporter and importer in js/io carry their own, fuller versions.)
     SW.charts.toOOXML(element|chart) -> {chartXml}
     SW.charts.fromOOXML(xmlString|Document) -> chart model */
(function () {
  'use strict';
  var SW = window.SW, U = SW.util;
  var C = SW.charts = SW.charts || {};
  var NS = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
  var TAGS = { column: 'bar', bar: 'bar', line: 'line', area: 'area', pie: 'pie', doughnut: 'doughnut', scatter: 'scatter', bubble: 'bubble', radar: 'radar' };

  function points(values) {
    return '<c:ptCount val="' + values.length + '"/>' + values.map(function (v, i) { return '<c:pt idx="' + i + '"><c:v>' + U.esc(String(v)) + '</c:v></c:pt>'; }).join('');
  }
  function strings(tag, values) { return '<c:' + tag + '><c:strLit>' + points(values) + '</c:strLit></c:' + tag + '>'; }
  function numbers(tag, values) { return '<c:' + tag + '><c:numLit>' + points(values.map(function (v) { return +v || 0; })) + '</c:numLit></c:' + tag + '>'; }

  C.toOOXML = function (el) {
    var chart = el.chart || el, kind = TAGS[chart.kind] || 'bar', xy = kind === 'scatter' || kind === 'bubble';
    var series = (chart.series || []).map(function (s, i) {
      return '<c:ser><c:idx val="' + i + '"/><c:order val="' + i + '"/><c:tx><c:v>' + U.esc(s.name || '') + '</c:v></c:tx>' +
        (xy ? numbers('xVal', s.x || s.vals.map(function (_, j) { return j + 1; })) + numbers('yVal', s.vals) : strings('cat', chart.cats || []) + numbers('val', s.vals)) +
        '</c:ser>';
    }).join('');
    var head = '';
    if (kind === 'bar') {
      head = '<c:barDir val="' + (chart.kind === 'bar' ? 'bar' : 'col') + '"/><c:grouping val="' + ({ stacked: 'stacked', percent: 'percentStacked' }[chart.grouping] || 'clustered') + '"/>';
    }
    return {
      chartXml: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace ' + NS + '><c:chart><c:plotArea><c:layout/><c:' + kind + 'Chart>' +
        head + series + '</c:' + kind + 'Chart></c:plotArea></c:chart></c:chartSpace>'
    };
  };

  C.fromOOXML = function (xml) {
    var doc = typeof xml === 'string' ? new DOMParser().parseFromString(xml, 'application/xml') : xml;
    function all(node, tag) { return node ? Array.prototype.slice.call(node.getElementsByTagNameNS('*', tag)) : []; }
    var plot = all(doc, 'plotArea')[0];
    var graph = plot && Array.prototype.filter.call(plot.children, function (n) { return /Chart$/.test(n.localName); })[0];
    if (!graph) return C.defaultChart();
    var kind = graph.localName.replace('Chart', '');
    if (kind === 'bar') { var dir = all(graph, 'barDir')[0]; kind = dir && dir.getAttribute('val') === 'bar' ? 'bar' : 'column'; }
    var chart = C.defaultChart(kind);
    function values(node) { return all(node, 'pt').map(function (p) { var v = all(p, 'v')[0]; return v ? v.textContent : ''; }); }
    chart.cats = [];
    chart.series = all(graph, 'ser').map(function (s, i) {
      var tx = all(all(s, 'tx')[0], 'v')[0];
      if (!chart.cats.length) chart.cats = values(all(s, 'cat')[0]);
      var out = { name: tx ? tx.textContent : 'Series ' + (i + 1), vals: values(all(s, 'val')[0] || all(s, 'yVal')[0]).map(Number) };
      if (all(s, 'xVal')[0]) out.x = values(all(s, 'xVal')[0]).map(Number);
      return out;
    });
    return chart;
  };
})();
