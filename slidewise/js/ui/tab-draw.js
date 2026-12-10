(function () {
  'use strict';
  var SW = window.SW,
    E = SW.editor,
    S = SW.store,
    U = SW.util,
    pen = { kind: 'ink', tool: 'pen', color: '#242424', w: 2 },
    points = [];
  var pens = {
      pen: { color: '#242424', w: 2 },
      pencil: { color: '#676767', w: 1.5 },
      highlighter: { color: '#ffde39', w: 14 }
    },
    customPens = [];
  function reg(id, label, run) {
    SW.cmd.register(id, { label: label, run: run });
  }
  ['pen', 'pencil', 'highlighter'].forEach(function (k) {
    reg('draw.' + k, k.charAt(0).toUpperCase() + k.slice(1), function () {
      pen = Object.assign({}, pen, pens[k], { tool: k });
      E.setTool(pen);
    });
  });
  reg('draw.color', 'Ink Color', function (color) {
    pens[pen.tool].color = color;
    pen = Object.assign({}, pen, { color: color });
    E.setTool(pen);
  });
  reg('draw.width', 'Pen Thickness', function (w) {
    pens[pen.tool].w = U.clamp(+w || 2, 0.25, 32);
    pen = Object.assign({}, pen, { w: pens[pen.tool].w });
    E.setTool(pen);
  });
  reg('draw.eraser', 'Stroke Eraser', function () {
    E.setTool({ kind: 'eraser' });
  });
  reg('draw.lasso', 'Lasso Select', function () {
    E.setTool({ kind: 'lasso' });
  });
  reg('draw.savePen', 'Add Pen', function () {
    customPens.push(U.clone(pen));
    SW.ui.toast('Pen added');
  });
  reg('draw.usePen', 'Choose Pen', function (index) {
    if (customPens[index]) {
      pen = U.clone(customPens[index]);
      E.setTool(pen);
    }
  });
  SW.cmd.register('draw.touch', {
    label: 'Draw with Touch',
    isActive: function () {
      return S.state.drawWithTouch !== false;
    },
    run: function () {
      S.setState({ drawWithTouch: S.state.drawWithTouch === false });
    }
  });
  function coords(p, box) {
    return { x: p.x - box.x, y: p.y - box.y };
  }
  function linePath() {
    return E.strokePath(points, false, false);
  }
  E.registerTool('ink', {
    onDown: function (p) {
      points = [p];
    },
    onMove: function (p) {
      points.push(p);
      E.previewPath(linePath(), SW.color.css(pen.color, SW.model.currentTheme()), 'none', U.ptToPx(pen.w));
    },
    onUp: function (p) {
      points.push(p);
      var box = E.geo.aabbOfPoints(points);
      box.w = Math.max(1, box.w);
      box.h = Math.max(1, box.h);
      if (box.w === 1 && box.h === 1) points.push({ x: p.x + 0.01, y: p.y + 0.01 });
      var stroke = {
        d: E.strokePath(
          points.map(function (q) {
            return coords(q, box);
          }),
          false,
          false
        ),
        color: pen.color,
        w: pen.w,
        alpha: pen.tool === 'highlighter' ? 0.45 : pen.tool === 'pencil' ? 0.75 : 1,
        tool: pen.tool
      };
      var el = SW.model.newElement('ink', Object.assign({}, box, { paths: [stroke] }));
      S.mutate('Draw ink', function () {
        S.elements().push(el);
      });
      E.clearDrawingPreview();
    }
  });
  var erased;
  function erase(p) {
    var hit = E.hitTest(p.x, p.y);
    if (hit) {
      var e = hit.at(-1);
      if (e.type === 'ink' && !e.locked) {
        erased.add(e.id);
        var node = E.elementNode(e.id);
        if (node) node.style.visibility = 'hidden';
      }
    }
  }
  E.registerTool('eraser', {
    onDown: function (p) {
      erased = new Set();
      erase(p);
    },
    onMove: erase,
    onUp: function () {
      S.mutate('Erase ink', function () {
        erased.forEach(function (id) {
          var p = E.pathOf(id);
          if (p) p.list.splice(p.list.indexOf(p.el), 1);
        });
      });
    },
    onCancel: E.rerender
  });
  // Split each line segment at its intersections with the circular eraser.
  // Chunks outside the circle retain the original pen style.
  function trimStroke(stroke, center, radius) {
    var P=SW.shapes.pathUtil, chunks=[],changed=false;
    P.flatten(P.parse(stroke.d)).forEach(function(poly){
      var chunk=null;
      for(var i=1;i<poly.pts.length;i++){
        var a=poly.pts[i-1],b=poly.pts[i],dx=b[0]-a[0],dy=b[1]-a[1],ox=a[0]-center.x,oy=a[1]-center.y;
        var aa=dx*dx+dy*dy,bb=2*(ox*dx+oy*dy),cc=ox*ox+oy*oy-radius*radius,disc=bb*bb-4*aa*cc,cuts=[0,1];
        if(!aa)continue;
        if(disc>0){var q=Math.sqrt(disc);[(-bb-q)/(2*aa),(-bb+q)/(2*aa)].forEach(function(t){if(t>0&&t<1)cuts.push(t);});cuts.sort(function(l,r){return l-r;});}
        for(var j=1;j<cuts.length;j++){
          var lo=cuts[j-1],hi=cuts[j],mid=(lo+hi)/2;
          if(Math.hypot(ox+mid*dx,oy+mid*dy)<=radius){changed=true;chunk=null;continue;}
          if(!chunk){chunk={pts:[[a[0]+lo*dx,a[1]+lo*dy]],closed:false};chunks.push(chunk);}
          chunk.pts.push([a[0]+hi*dx,a[1]+hi*dy]);
        }
      }
    });
    if(!changed)return stroke;
    return chunks.length?Object.assign({},stroke,{d:P.polysToD(chunks,3)}):null;
  }
  var trimmed;
  function trimAt(point){
    var radius=S.state.tool.radius/E.scale();
    SW.model.walk(S.elements(),function(el){
      if(el.type!=='ink'||el.hidden||el.locked)return;
      var path=E.pathOf(el.id);if(path.parents.some(function(p){return p.locked||p.hidden;}))return;
      var geo=E.geomOf(el),M=E.geo.mul(E.geo.parentMatrix(path.parents),E.geo.elemM(geo)),pt=E.geo.apply(E.geo.inv(M),point.x,point.y);pt.x-=geo.x;pt.y-=geo.y;
      if(pt.x<-radius||pt.y<-radius||pt.x>geo.w+radius||pt.y>geo.h+radius)return;
      var current=trimmed.get(el.id)||el.paths,next=current.map(function(stroke){return trimStroke(stroke,pt,radius+U.ptToPx(stroke.w||1)/2);});
      if(next.some(function(stroke,i){return stroke!==current[i];})){next=next.filter(Boolean);trimmed.set(el.id,next);E.previewTop(Object.assign({},el,{paths:next}));}
    });
  }
  E.registerTool('pointEraser',{onDown:function(p){trimmed=new Map();trimAt(p);},onMove:trimAt,onCancel:E.rerender,onUp:function(p){
    trimAt(p);S.mutate('Erase part of stroke',function(){trimmed.forEach(function(paths,id){var path=E.pathOf(id);if(!path)return;if(paths.length)path.el.paths=paths;else path.list.splice(path.index,1);});});E.rerender();
  }});
  reg('draw.pointEraser','Point Eraser',function(size){E.setTool({kind:'pointEraser',radius:+size||8});});
  E.registerTool('lasso', {
    onDown: function (p) {
      points = [p];
    },
    onMove: function (p) {
      points.push(p);
      E.previewPath(linePath() + 'Z', '#0f6cbd', 'rgba(15,108,189,.08)');
    },
    onUp: function () {
      var path = new Path2D(linePath() + 'Z'),
        ctx = document.createElement('canvas').getContext('2d');
      var ids = S.elements()
        .filter(function (el) {
          var b = E.topLevelAABB(el);
          return !el.hidden && ctx.isPointInPath(path, b.x + b.w / 2, b.y + b.h / 2);
        })
        .map(function (el) {
          return el.id;
        });
      E.setTool(null);
      S.select(ids);
    }
  });
  function recognize(el) {
    if (el.paths.length !== 1) return null;
    var pts = SW.shapes.pathUtil.flatten(SW.shapes.pathUtil.parse(el.paths[0].d)).flatMap(function (l) {
      return l.pts;
    });
    if (pts.length < 2) return null;
    var w = Math.max(1, el.w),
      h = Math.max(1, el.h),
      a = pts[0],
      b = pts.at(-1),
      dist = Math.hypot(b[0] - a[0], b[1] - a[1]),
      diag = Math.hypot(w, h);
    if (dist > 0.72 * diag) {
      var deviation = Math.max.apply(
        null,
        pts.map(function (p) {
          return Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / dist;
        })
      );
      if (deviation < diag * 0.08) return { prst: 'line', flipH: b[0] < a[0], flipV: b[1] < a[1] };
    }
    if (dist > 0.35 * diag || pts.length < 5) return null;
    var normalized = pts.map(function (p) {
      return [p[0] / w, p[1] / h];
    });
    var rectangle = normalized.every(function (p) {
      return Math.min(p[0], p[1], 1 - p[0], 1 - p[1]) < 0.13;
    });
    if (rectangle) return { prst: 'rect' };
    var ellipse =
      normalized.reduce(function (v, p) {
        return v + Math.abs(Math.hypot(2 * p[0] - 1, 2 * p[1] - 1) - 1);
      }, 0) / normalized.length;
    return ellipse < 0.23 ? { prst: 'ellipse' } : null;
  }
  reg('ink.convert', 'Convert Ink to Shape', function () {
    E.changeSelected('Convert ink to shape', function (el) {
      if (el.type !== 'ink') return;
      var recognized = recognize(el);
      el.type = 'shape';
      el.prst = 'rect';
      if (recognized) Object.assign(el, recognized);
      else
        el.custGeom = {
          w: el.inkSize ? el.inkSize.w : el.w,
          h: el.inkSize ? el.inkSize.h : el.h,
          paths: el.paths.map(function (p) {
            return { d: p.d, fill: false, stroke: true };
          })
        };
      el.fill = { type: 'none' };
      el.line = { type: 'solid', color: el.paths[0].color, w: el.paths[0].w };
      delete el.paths;
    });
  });
  // Compare normalized ink silhouettes with locally rendered glyphs. The
  // recognition dialog lets the author correct ambiguous handwritten letters.
  var glyphCache=new Map(),sampleSize=28;
  function glyphMask(canvas) {
    var ctx=canvas.getContext('2d',{willReadFrequently:true}),ww=canvas.width,hh=canvas.height,data=ctx.getImageData(0,0,ww,hh).data,left=ww,right=0,top=hh,bottom=0;
    for(var y=0;y<hh;y++)for(var x=0;x<ww;x++)if(data[(y*ww+x)*4+3]>60){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
    if(right<left||bottom<top)return null;
    var small=document.createElement('canvas');small.width=small.height=sampleSize;var g=small.getContext('2d',{willReadFrequently:true});
    g.drawImage(canvas,left,top,right-left+1,bottom-top+1,2,2,sampleSize-4,sampleSize-4);
    var pixels=g.getImageData(0,0,sampleSize,sampleSize).data,points=[],distance=new Float32Array(sampleSize*sampleSize);
    for(var i=0;i<distance.length;i++){if(pixels[i*4+3]>50){points.push(i);distance[i]=0;}else distance[i]=100;}
    // Two-pass distance transform with diagonal neighbours.
    for(var pass=0;pass<2;pass++){var dir=pass?-1:1;
      for(var j=pass?distance.length-1:0;j>=0&&j<distance.length;j+=dir){
        var col=j%sampleSize,row=Math.floor(j/sampleSize),nx=col-dir,ny=row-dir,d=distance[j];
        if(nx>=0&&nx<sampleSize)d=Math.min(d,distance[j-dir]+1);
        if(ny>=0&&ny<sampleSize){d=Math.min(d,distance[j-dir*sampleSize]+1);if(nx>=0&&nx<sampleSize)d=Math.min(d,distance[j-dir*(sampleSize+1)]+1.4);if(col+dir>=0&&col+dir<sampleSize)d=Math.min(d,distance[j-dir*(sampleSize-1)]+1.4);}
        distance[j]=d;
      }
    }
    return {points:points,distance:distance,ratio:(right-left+1)/(bottom-top+1)};
  }
  function templates(math){
    if(glyphCache.has(math))return glyphCache.get(math);
    var alphabet=math?'0123456789xyzab()+−×÷=<>/π':'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,!?-',out=[];
    ['Arial','Georgia','Comic Sans MS'].forEach(function(font){Array.from(alphabet).forEach(function(c){
      var cv=document.createElement('canvas');cv.width=90;cv.height=85;var ctx=cv.getContext('2d');ctx.font='60px "'+font+'"';ctx.fillText(c,6,63);
      var mask=glyphMask(cv);if(mask)out.push({c:c,mask:mask});
    });});glyphCache.set(math,out);return out;
  }
  function recognizeGroup(strokes,math){
    var box=U.unionRects(strokes.map(function(o){return o.box;})),cv=document.createElement('canvas');cv.width=cv.height=128;
    var ctx=cv.getContext('2d'),scale=115/Math.max(1,box.w,box.h);ctx.translate(6,6);ctx.scale(scale,scale);ctx.translate(-box.x,-box.y);ctx.lineJoin='round';ctx.lineCap='round';
    strokes.forEach(function(o){ctx.save();ctx.transform.apply(ctx,o.matrix);ctx.translate(o.geom.x,o.geom.y);o.el.paths.forEach(function(path){ctx.lineWidth=Math.max(U.ptToPx(path.w||2),2/scale);ctx.stroke(new Path2D(path.d));});ctx.restore();});
    var mask=glyphMask(cv);if(!mask)return '';var best='',score=Infinity;
    function near(a,b){return a.points.reduce(function(v,i){return v+Math.min(10,b.distance[i]);},0)/(a.points.length||1);}
    templates(math).forEach(function(t){var d=near(mask,t.mask)+near(t.mask,mask)+Math.min(3,Math.abs(Math.log(mask.ratio/t.mask.ratio)))*1.3;if(d<score){score=d;best=t.c;}});
    return best;
  }
  function inkPaths(){return E.selectedPaths().filter(function(path){return path.el.type==='ink'&&!path.el.locked&&!path.parents.length;});}
  async function convertInk(math){
    var strokes=inkPaths().map(function(path){var g=E.geomOf(path.el);return {el:path.el,geom:g,matrix:E.geo.elemM(g),box:E.topLevelAABB(path.el)};});
    if(!strokes.length)return;strokes.sort(function(a,b){return a.box.x-b.box.x;});
    var groups=[],extent=-Infinity,whole=U.unionRects(strokes.map(function(o){return o.box;})),last=0,parts=[];
    strokes.forEach(function(o){if(o.box.x>=extent+1||!groups.length)groups.push([]);groups.at(-1).push(o);extent=Math.max(extent,o.box.x+o.box.w);});
    groups.forEach(function(group,i){var box=U.unionRects(group.map(function(o){return o.box;}));parts.push((i&&box.x-last>whole.h*.45?' ':'')+recognizeGroup(group,math));last=box.x+box.w;});
    var ids=strokes.map(function(o){return o.el.id;}),container=S.container(),text=await SW.ui.prompt(math?'Review the recognized expression.':'Review the recognized text.',parts.join(''),{title:math?'Ink to Math':'Ink to Text'});
    if(!text||S.container()!==container||!ids.every(function(id){return !!E.pathOf(id);}))return;
    var props=Object.assign({},whole,{w:Math.max(whole.w,50),h:Math.max(whole.h,30)}),el;
    if(math){props.equation={latex:text.replace(/×/g,'\\times ').replace(/÷/g,'\\div ').replace(/−/g,'-'),display:true,size:Math.max(12,U.pxToPt(whole.h)*.7)};el=SW.model.newElement('equation',props);}
    else{props.text=SW.model.textBodyFromString(text);props.text.paras[0].sz=Math.max(10,U.pxToPt(whole.h)*.7);el=SW.model.newElement('textbox',props);}
    S.mutate(math?'Ink to math':'Ink to text',function(){var list=S.elements(),index=Math.min.apply(null,ids.map(function(id){return E.pathOf(id).index;}));ids.forEach(function(id){var p=E.pathOf(id);p.list.splice(p.index,1);});list.splice(index,0,el);});S.select(el.id);
  }
  ['Text','Math'].forEach(function(label){SW.cmd.register('ink.to'+label,{label:'Ink to '+label,isEnabled:function(){return inkPaths().length>0;},run:function(){return convertInk(label==='Math');}});});
  reg('ink.replay', 'Ink Replay', function () {
    var delay = 0;
    S.elements()
      .filter(function (el) {
        return el.type === 'ink';
      })
      .forEach(function (el) {
        var n = E.elementNode(el.id);
        if (!n) return;
        n.querySelectorAll('path').forEach(function (path) {
          var len = path.getTotalLength();
          path.animate(
            [
              { strokeDasharray: len, strokeDashoffset: len },
              { strokeDasharray: len, strokeDashoffset: 0 }
            ],
            { duration: 480, delay: delay, fill: 'backwards' }
          );
          delay += 480;
        });
      });
  });
  SW.onReady(function () {
    if (!SW.ribbon) return;
    function btn(id, icon) {
      return { type: 'button', label: SW.cmd.get(id).label, cmd: id, icon: icon, size: 'large' };
    }
    SW.ribbon.addGroup('draw', {
      id: 'drawing-tools',
      label: 'Drawing Tools',
      order: 10,
      controls: [
        btn('select.objects', 'select'),
        btn('draw.lasso', 'lasso'),
        {type:'split',label:'Eraser',icon:'eraser',size:'large',cmd:'draw.eraser',menu:[{label:'Stroke Eraser',cmd:'draw.eraser'}].concat([['Small',4],['Medium',8],['Large',16]].map(function(v){return {label:v[0]+' Point Eraser',cmd:'draw.pointEraser',args:v[1]};}))},
        btn('draw.pen', 'pen'),
        btn('draw.pencil', 'pencil'),
        btn('draw.highlighter', 'highlighter'),
        {
          type: 'menu',
          label: 'Pens',
          icon: 'pen',
          menu: function () {
            return customPens
              .map(function (p, i) {
                return { label: p.tool + ' ' + (i + 1) + ' · ' + p.w + ' pt', cmd: 'draw.usePen', args: i };
              })
              .concat([{ label: 'Add current pen', cmd: 'draw.savePen' }]);
          }
        },
        { type: 'button', label: 'Draw with Touch', cmd: 'draw.touch', icon: 'pen', toggle: true },
        {
          type: 'color',
          label: 'Ink Color',
          cmd: 'draw.color',
          icon: 'shape-fill',
          get: function () {
            return pen.color;
          }
        },
        {
          type: 'menu',
          label: 'Thickness',
          icon: 'line-weight',
          menu: [0.5, 1, 2, 3, 5, 8, 14].map(function (w) {
            return { label: w + ' pt', cmd: 'draw.width', args: w };
          })
        }
      ]
    });
    SW.ribbon.addGroup('draw', {
      id: 'ink-convert',
      label: 'Ink',
      order: 20,
      controls: [btn('ink.convert', 'shapes'),btn('ink.toText','textbox'),btn('ink.toMath','equation'),btn('ink.replay', 'play')]
    });
  }, 70);
})();
