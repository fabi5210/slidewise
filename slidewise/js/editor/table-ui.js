(function(){'use strict';var SW=window.SW,U=SW.util;
function add(type,props,label){var e=SW.model.newElement(type,props);SW.store.mutate(label||'Insert '+type,function(){var c=SW.store.container();if(c)c.elements.push(e);});SW.store.select(e.id);return e;}
SW.objectInsert=add;
function selected(type,fn,label){var ids=SW.store.state.selection.slice();SW.store.mutate(label,function(){ids.forEach(function(id){var h=SW.store.find(id);if(h&&h.el.type===type)fn(h.el);});});}
SW.onReady(function(){var C=SW.cmd;C.register('insert.table',{label:'Table',run:function(a){a=a||{};var rows=U.clamp(+a.rows||3,1,30),cols=U.clamp(+a.cols||3,1,20);add('table',{x:280,y:200,w:720,h:300,table:SW.table.create(rows,cols)},'Insert table');}});
C.register('table.style',{label:'Table Style',run:function(id){selected('table',function(e){e.table.style=id;},'Table style');}});
C.register('table.flag',{label:'Table Style Option',run:function(flag){selected('table',function(e){e.table.flags[flag]=!e.table.flags[flag];},'Table style option');}});
C.register('table.addRow',{label:'Insert Row Below',run:function(){selected('table',function(e){var t=e.table,h=t.rows[0].h;t.rows.push({h:h,cells:t.cols.map(function(){return {text:SW.model.textBodyFromString('')};})});e.h+=h;},'Insert table row');}});
C.register('table.addColumn',{label:'Insert Column Right',run:function(){selected('table',function(e){var t=e.table,w=t.cols[0];t.cols.push(w);t.rows.forEach(function(r){r.cells.push({text:SW.model.textBodyFromString('')});});e.w+=w;},'Insert table column');}});
C.register('table.deleteRow',{label:'Delete Row',run:function(){selected('table',function(e){if(e.table.rows.length>1)e.h-=e.table.rows.pop().h;},'Delete table row');}});
C.register('table.deleteColumn',{label:'Delete Column',run:function(){selected('table',function(e){if(e.table.cols.length>1){e.w-=e.table.cols.pop();e.table.rows.forEach(function(r){r.cells.pop();});}},'Delete table column');}});
if(!SW.ribbon)return;SW.ribbon.addGroup('insert',{id:'tables',label:'Tables',order:20,controls:[{type:'button',label:'Table',cmd:'insert.table',size:'large'}]});
SW.ribbon.addGroup('tableDesign',{id:'tableStyles',label:'Table Styles',controls:[{type:'menu',label:'Table Styles',menu:function(){return SW.tableStyles.list().map(function(s){return {label:s.name,cmd:'table.style',args:s.id};});}},{type:'button',label:'Header Row',cmd:'table.flag',args:'firstRow'},{type:'button',label:'Banded Rows',cmd:'table.flag',args:'bandRow'}]});
SW.ribbon.addGroup('tableLayout',{id:'tableRows',label:'Rows & Columns',controls:[{type:'button',label:'Insert Below',cmd:'table.addRow'},{type:'button',label:'Insert Right',cmd:'table.addColumn'},{type:'button',label:'Delete Row',cmd:'table.deleteRow'},{type:'button',label:'Delete Column',cmd:'table.deleteColumn'}]});},70);
})();
