# Microsoft PowerPoint (Desktop + Web) - Feature Inventory for a Browser-Based Clone

Legend: **P0** = core/must-have for a credible MVP, **P1** = should have for parity in common workflows, **P2** = nice-to-have / long tail.
Tags: `[D]` desktop-only (not in PowerPoint for the web), `[W]` available in web, `[365]` cloud/AI/subscription feature. Untagged = both.

Sources: Microsoft Support (keyboard shortcuts page fetched and used verbatim for section 22), Microsoft "New Office theme" support page (confirms Aptos + legacy theme renamed "Office Theme 2013-2022"), ECMA-376 / OOXML preset-shape and theme knowledge, general PowerPoint product knowledge. Items marked (verify) are from memory and worth a spot-check in the real app. 2023 theme hex values were cross-checked against two independent recollections and match.

---

## 0. High-level architecture notes (derived from PowerPoint's model)

- [ ] P0 Document model: Presentation -> Slide Master(s) -> Layouts -> Slides -> Shapes (placeholders, text boxes, pictures, tables, charts, SmartArt, media, groups, connectors)
- [ ] P0 Theme = color scheme (12 slots) + font scheme (major/minor) + effect/format scheme (fill/line/effect styles); stored per master
- [ ] P0 Placeholders inherit position, size, text formatting, bullets, background from layout -> master (inheritance chain with per-slide override and "Reset")
- [ ] P0 Units: EMU internally (914400/in, 12700/pt, 360000/cm); text in 1/100 pt; angles in 1/60000 deg
- [ ] P0 Object IDs, z-order list per slide, groups as nested trees
- [ ] P0 File format: .pptx (OOXML zip) import/export; .potx template; .ppsx show; .pdf export; .png/.jpg per slide (P1); .odp (P2); .ppt legacy (P2)
- [ ] P0 Undo/redo stack (unlimited-ish, default 20 in desktop; configurable up to 150)
- [ ] P0 Autosave + version history `[365]` (P1); local persistence (P0)
- [ ] P1 Real-time co-authoring with presence cursors, comments, @mentions `[365]`
- [ ] P1 Accessibility: keyboard-navigable UI, alt text, reading order, high contrast themes
- [ ] P1 Zoom-independent vector rendering (SVG/canvas) with identical layout in editor, thumbnails, and slide show
- [ ] P2 Macros/VBA, add-ins (Office JS add-in model), COM `[D]`

---

## 1. File / Backstage

- [ ] P0 New (blank presentation)
- [ ] P0 New from template/theme gallery (Office themes, featured, personal/shared) 
- [ ] P0 Open (recent, OneDrive/SharePoint/This PC/Browse), Open recent list, pinned files
- [ ] P0 Save, Save As (name, format, location)
- [ ] P1 Save a Copy, Rename, Download a Copy `[W]`, Download as PDF `[W]`, Download as ODP `[W]`
- [ ] P0 Export: PDF, PPTX; P1 PNG/JPEG/GIF/TIFF/SVG per slide; P1 Export > Create a Video (MP4/WMV, quality presets, seconds per slide, use recorded timings) `[D]`; P2 Create Animated GIF `[D]`; P2 Package for CD/Folder `[D]`; P2 Create Handouts (send to Word) `[D]`; P2 Change File Type (.pptx, .pptm, .ppsx, .potx, .odp, .pdf, .xps, .mp4, .wmv, .gif, .png, .jpg, .tif, .bmp, .wmf, .emf, .svg, .rtf outline)
- [ ] P0 Print: copies, printer, print range (All, Selection, Current slide, Custom range), Layout (Full Page Slides, Notes Pages, Outline, Handouts 1/2/3/4/6/9 per page horizontal/vertical), Collated, Color/Grayscale/Pure B&W, Frame slides, Scale to fit paper, High quality, Print comments/ink, Print hidden slides, Header & Footer link, Edit Header & Footer
- [ ] P1 Print preview pane with page navigation and zoom
- [ ] P1 Share: invite people (view/edit), copy link, link settings (anyone/org/specific, expiry, password), send as attachment/PDF, present online / Teams `[365]`
- [ ] P1 Info: Properties (title, tags, categories, author, last modified by, size, slides, hidden slides, notes count, words), Show All Properties, Protect Presentation (Mark as Final, Encrypt with Password, Restrict Access, Add Digital Signature) `[D]`, Inspect Presentation (Document Inspector, Check Accessibility, Check Compatibility), Version History, Manage Presentation (recover unsaved)
- [ ] P2 Trust/permissions: Read-only recommended, passwords to open/modify
- [ ] P1 Close
- [ ] P1 Options dialog (General, Proofing/AutoCorrect, Save, Language, Accessibility, Advanced, Customize Ribbon, QAT, Add-ins, Trust Center)
  - [ ] P1 General: UI theme (colorful/dark gray/black/white), user name/initials, start screen, default view
  - [ ] P1 Proofing: AutoCorrect options (correct two initial capitals, capitalize first letter of sentences, capitalize day names, correct accidental caps lock, replace text as you type list e.g. (c) -> ©, :) -> emoji, -- -> en/em dash, 1/2 -> ½), AutoFormat As You Type (straight->smart quotes, ordinals 1st -> superscript, fractions, hyphens -> dashes, internet paths -> hyperlinks, auto bullets/numbering lists, autofit title/body text to placeholder), Math AutoCorrect, spelling rules (ignore UPPERCASE, ignore words with numbers, flag repeated words, custom dictionaries, contextual spelling)
  - [ ] P1 Save: default file format, AutoRecover interval (10 min default), embed fonts in file (embed only characters used / embed all), default local file location
  - [ ] P2 Advanced: undo levels, show this number of recent presentations, cut-copy-paste (paste options button, "use destination theme", smart cut/paste), image size & quality (discard editing data, do not compress, default resolution 220 ppi), chart data points follow shape, display (units: inches/cm/mm/pt/pica, show all windows in taskbar, disable hardware graphics acceleration), slide show options (show menu on right-click, show popup toolbar, prompt to keep ink annotations, end with black slide), print options, Link/embed fonts
  - [ ] P2 Customize ribbon / Quick Access Toolbar (Save, Undo, Redo, Start From Beginning default; user can add any command; position above/below ribbon)
- [ ] P1 Account / Feedback / Account info (n/a for clone)

### Quick Access Toolbar & Title bar
- [ ] P0 Autosave toggle, filename + saved status, Search box (Tell Me / "Search")
- [ ] P0 QAT: Save, Undo (with history dropdown), Redo, Start from Beginning, Customize QAT
- [ ] P1 Collapse/expand ribbon (Ctrl+F1), Pin ribbon, Show Tabs only, Show Tabs and Commands, Auto-hide ribbon (full screen)
- [ ] P1 Simplified ribbon (single-line) vs Classic ribbon `[W]`
- [ ] P1 Share button, Comments button, Present button / Record button, Copilot button `[365]`
- [ ] P2 Account/profile avatar; co-author avatars

---

## 2. Home tab

### 2.1 Clipboard
- [ ] P0 Paste (Ctrl+V) with Paste Options: Use Destination Theme, Keep Source Formatting, Embed `[D]`, Picture, Keep Text Only
- [ ] P0 Paste Special: Paste as picture (PNG, JPEG, GIF, Enhanced Metafile, SVG, Device Independent Bitmap), Paste Link `[D]`, HTML, Unformatted Text, Formatted Text (RTF)
- [ ] P0 Cut, Copy (+ Copy as Picture `[D]`), Duplicate (Ctrl+D)
- [ ] P0 Format Painter (single-click one use; double-click sticky; Ctrl+Shift+C/V); copies text + shape formatting
- [ ] P1 Clipboard task pane (24 items) `[D]`
- [ ] P1 Paste from external sources (HTML from web, images from OS clipboard, Excel ranges as table or linked object, text with formatting from Word)

### 2.2 Slides
- [ ] P0 New Slide (split button): gallery of layouts from current master + Duplicate Selected Slides, Slides from Outline `[D]`, Reuse Slides (Slide Library, open other .pptx, "Keep source formatting" checkbox)
- [ ] P0 Layout gallery (change layout of selected slides; maintains placeholder content)
- [ ] P0 Reset (reset position/size/formatting of placeholders to layout)
- [ ] P1 Section: Add Section, Rename Section, Remove Section, Remove All Sections, Remove Section & Slides, Collapse All, Expand All, Move Section Up/Down
- [ ] P0 Delete slide, Hide Slide (toggle), Duplicate slide

### 2.3 Font
- [ ] P0 Font family dropdown (theme fonts at top: +Headings / +Body; Recently used; All fonts; live preview on hover; searchable); `[W]` includes cloud fonts
- [ ] P0 Font size combobox (1-4000 pt; presets 8,9,10,10.5,11,12,14,16,18,20,24,28,32,36,40,44,48,54,60,66,72,80,88,96)
- [ ] P0 Increase / Decrease Font Size (Ctrl+Shift+> / <; steps through preset list)
- [ ] P0 Bold, Italic, Underline (+ underline styles dropdown `[D]`: single, double, dotted, dashed, dash-dot, wavy, heavy variants; underline color)
- [ ] P1 Text Shadow, Strikethrough, Double Strikethrough (dialog)
- [ ] P1 Character Spacing: Very Tight, Tight, Normal, Loose, Very Loose, More Spacing... (Condensed/Expanded by pt)
- [ ] P0 Font Color (theme colors grid 10x6 incl. tints, standard colors 10, Recent Colors, More Colors (Standard hex-wheel + Custom RGB/HSL/hex), Eyedropper, Gradient > (text gradient) )
- [ ] P1 Change Case: Sentence case., lowercase, UPPERCASE, Capitalize Each Word, tOGGLE cASE (Shift+F3 cycles)
- [ ] P1 Clear All Formatting (Ctrl+Space)
- [ ] P1 Text Highlight Color (+ No Color, More Colors, eyedropper)
- [ ] P1 Font dialog (Ctrl+T): Latin text font, Complex scripts font, Font style (Regular/Italic/Bold/Bold Italic), Size, Font color, Underline style/color, Effects (Strikethrough, Double Strikethrough, Superscript, Subscript with Offset %, Small Caps, All Caps, Equalize Character Height), Character Spacing tab (Spacing, By, Kerning for fonts above N pt)
- [ ] P1 Superscript (Ctrl+Shift++), Subscript (Ctrl+=) 
- [ ] P2 OpenType features (ligatures, stylistic sets), Text Fill/Outline/Effects (in Shape Format > WordArt Styles): see section 13

### 2.4 Paragraph
- [ ] P0 Bullets (toggle + library): None, Filled Round, Hollow Round, Filled Square, Hollow Square, Star, Arrow, Checkmark; Define New Bullet; Bullets and Numbering dialog (Bulleted tab: size % of text, color, Picture..., Customize... symbol font)
- [ ] P0 Numbering (toggle + library): None, 1. 2. 3., 1) 2) 3), I. II. III., A. B. C., a) b) c), a. b. c., i. ii. iii.; Start at; size; color; Picture bullets
- [ ] P0 Decrease / Increase List Level (Tab / Shift+Tab; 9 levels)
- [ ] P0 Line Spacing: 1.0, 1.5, 2.0, 2.5, 3.0, Line Spacing Options (Paragraph dialog: Before/After pt, Single/1.5 lines/Double/At least/Exactly/Multiple at)
- [ ] P0 Align Left / Center / Right / Justify (Ctrl+L/E/R/J); P1 Distributed, Justify Low/Medium/High (Kashida), Thai Distributed
- [ ] P1 Columns: One, Two, Three, More Columns (number, spacing)
- [ ] P1 Text Direction: Horizontal, Rotate all text 90, Rotate all text 270, Stacked, Rotate East Asian/ Vertical... 
- [ ] P1 Align Text: Top, Middle, Bottom, (+ Top Centered, Middle Centered, Bottom Centered, Top Anchor Center (More Options))
- [ ] P1 Convert to SmartArt Graphic (gallery of list/process/etc. layouts; "More SmartArt Graphics")
- [ ] P1 Paragraph dialog: General (Alignment, Direction LTR/RTL), Indentation (Before text, Special: None/First line/Hanging, By), Spacing (Before, After, Line spacing), Tabs button (tab stops: left/center/right/decimal, leader n/a; default tab stops 1")
- [ ] P1 Ruler indent markers (first line, hanging, left indent), tab stop selector in ruler corner
- [ ] P1 Text Box Options (Format Shape > Text Options > Text Box): Vertical alignment, Text direction, Do not Autofit / Shrink text on overflow / Resize shape to fit text, Wrap text in shape, internal margins (left 0.1", right 0.1", top 0.05", bottom 0.05" default), Columns

### 2.5 Drawing
- [ ] P0 Shapes gallery (see section 12 for complete list)
- [ ] P0 Arrange dropdown: Bring to Front, Send to Back, Bring Forward, Send Backward (+ Bring in Front of Text n/a), Group/Regroup/Ungroup, Align (Left, Center, Right, Top, Middle, Bottom, Distribute Horizontally, Distribute Vertically, Align to Slide, Align Selected Objects, View Gridlines, Grid Settings), Rotate (Rotate Right 90, Rotate Left 90, Flip Vertical, Flip Horizontal, More Rotation Options), Selection Pane
- [ ] P0 Quick Styles (Shape Styles gallery 7 columns x 6 rows: Colored Outline, Colored Fill, Light 1 Outline Colored Fill, Subtle Effect, Moderate Effect, Intense Effect, + Other Theme Fills (Background styles 1-12))
- [ ] P0 Shape Fill: theme colors, standard colors, No Fill, More Fill Colors, Eyedropper, Picture..., Gradient (Light Variations: 9 linear/radial presets; Dark Variations; More Gradients), Texture (24 presets: Papyrus, Canvas, Denim, Woven mat, Water droplets, Paper bag, Fish fossil, Sand, Green marble, White marble, Brown marble, Granite, Newsprint, Recycled paper, Parchment, Stationery, Blue tissue paper, Pink tissue paper, Purple mesh, Bouquet, Cork, Walnut, Oak, Medium wood)
- [ ] P0 Shape Outline: color, No Outline, Weight (1/4, 1/2, 3/4, 1, 1 1/2, 2 1/4, 3, 4 1/2, 6 pt, More Lines), Sketched (None, Freehand, Curved, Scribble), Dashes (Solid, Square Dot, Round Dot, Dash, Dash Dot, Long Dash, Long Dash Dot, Long Dash Dot Dot, More Lines), Arrows (begin/end type, size)
- [ ] P0 Shape Effects: Preset (12 presets), Shadow (Outer 9, Inner 9, Perspective 9, + Shadow Options: color, transparency, size, blur, angle, distance), Reflection (None + 9 variations: tight/half/full at offsets), Glow (None + 4 sizes x 6 accent colors = 24 variations + More Glow Colors), Soft Edges (None, 1,2.5,5,10,25,50 pt), Bevel (12 presets: Circle, Relaxed Inset, Cross, Cool Slant, Angle, Soft Round, Convex, Slope, Divot, Riblet, Hard Edge, Art Deco + 3-D Options), 3-D Rotation (Parallel 9, Perspective 8, Oblique 8; + 3-D Rotation Options X/Y/Z, perspective, keep text flat, distance from ground)
- [ ] P1 Format Painter, Set as Default Shape / Text Box / Line (Right-click)

### 2.6 Editing
- [ ] P0 Find (Ctrl+F; match case, whole words only; find in text of slides, notes optional)
- [ ] P0 Replace (Ctrl+H) + Replace Fonts (Replace Font > With)
- [ ] P1 Select: Select All, Select Objects, Selection Pane (Alt+F10: list objects, rename F2, show/hide eye, reorder drag, lock `[365]`), Select Objects Pane
- [ ] P1 Dictate (microphone, speech-to-text) `[365]`
- [ ] P2 Designer (design ideas pane) `[365]`
- [ ] P2 Add-ins button; Copilot `[365]`

---

## 3. Insert tab

### 3.1 Slides
- [ ] P0 New Slide, Layout, (see Home)
- [ ] P1 Reuse Slides, Slides from Outline `[D]`, Section Zoom/Slide Zoom (see Links)

### 3.2 Tables
- [ ] P0 Insert Table: grid picker (up to 10x8), Insert Table dialog (columns/rows), Draw Table (pencil), Eraser, Excel Spreadsheet (embedded) `[D]`, Quick Tables (Calendar, Double Table, Tabular List, With Subheads, Matrix) `[D]`
- [ ] P0 Tables features: see section 11 (Table Design/Layout)

### 3.3 Images
- [ ] P0 Pictures: This Device..., Stock Images (Images, Icons, Cutout People, Stickers, Illustrations, Videos, GIFs) `[365]`, Online Pictures / Bing `[365]`
- [ ] P1 Screenshot (Available windows, Screen Clipping) `[D]`
- [ ] P1 Photo Album (New Photo Album: Insert from file/disk; Picture options: Captions below ALL pictures, ALL pictures black and white; Album Layout: Fit to slide / 1,2,4 pictures (with/without title), Frame shape: Rectangle, Rounded, Simple frame white/black, Compound frame black, Center shadow rectangle, Soft edge rectangle; Theme; reorder, rotate, contrast, brightness) `[D]`
- [ ] P1 Drag-drop from OS, paste image from clipboard (P0), supported formats: PNG, JPG, GIF (animated), BMP, TIFF, SVG, EMF, WMF, WebP (P1), HEIC (P2)

### 3.4 Illustrations
- [ ] P0 Shapes (gallery)
- [ ] P1 Icons (stock icons library: People, Faces, Technology and electronics, Analytics, Commerce, Medical, Education, Arrows, Interface, Buildings, Nature, Animals, Food, Sports, Transportation, Tools, etc.; SVG recolor via Graphics Format > Graphics Fill, Convert to Shape) `[365]`
- [ ] P1 3D Models (This Device, Stock 3D Models; 3D Model Views gallery; Pan & Zoom; 3D rotate handle) `[D]`
- [ ] P1 SmartArt (see section 14)
- [ ] P0 Chart (see section 15)
- [ ] P2 Screenshot

### 3.5 Forms (web: n/a)
- [ ] P2 Forms (Microsoft Forms poll/quiz embed) `[365]`

### 3.6 Add-ins
- [ ] P2 Get Add-ins, My Add-ins (Office Add-ins store, task-pane add-ins; e.g., Pickit, Visio Data Visualizer, Zoom)
- [ ] P2 Visio Data Visualizer

### 3.7 Links
- [ ] P0 Link (Ctrl+K): Existing File or Web Page, Place in This Document (slide titles, First/Last/Next/Previous Slide, Custom Shows), Create New Document, E-mail Address; Text to display; ScreenTip...; Target Frame...; Remove Link; Edit/Open/Copy Hyperlink via context menu
- [ ] P1 Action (Insert > Action): Mouse Click and Mouse Over tabs: None, Hyperlink to (Next Slide, Previous Slide, First Slide, Last Slide, Last Slide Viewed, End Show, Custom Show, Slide..., URL, Other PowerPoint Presentation, Other File), Run Program, Run Macro, Object Action (Activate Contents, Edit, Open), Play sound (None, Stop Previous Sound, Other Sound, built-in: Applause, Arrow, Bomb, Breeze, Camera, Cash Register, Chime, Click, Coin, Drum Roll, Explosion, Hammer, Laser, Push, Suction, Throw, Typewriter, Vacuum, Voltage, Whoosh, Wind), Highlight click
- [ ] P1 Zoom: Summary Zoom, Section Zoom, Slide Zoom (Zoom options: Return to Zoom, Zoom Transition, image selection, Zoom Background) `[D/W partial]`

### 3.8 Comments
- [ ] P0 New Comment (Ctrl+Alt+M): modern comments pane with threads, replies, resolve/reopen, @mention, edit/delete, filter by author/status, navigate Next/Previous, Show Comments toggle, comment pins on slide, "Resolved" greyed
- [ ] P1 Legacy comments (Review pane) conversion

### 3.9 Text
- [ ] P0 Text Box (click-drag, horizontal; Vertical Text Box) 
- [ ] P1 Header & Footer dialog: Slide tab (Date and time: Update automatically (formats list, language, calendar type) / Fixed; Slide number; Footer text; Don't show on title slide; Apply / Apply to All), Notes and Handouts tab (Date/time, Header, Page number, Footer)
- [ ] P1 WordArt gallery (see section 13)
- [ ] P1 Date & Time (insert as text: formats list; Update automatically)
- [ ] P1 Slide Number (insert field `<#>`)
- [ ] P2 Object (Insert Object: Create new / Create from file; Link; Display as icon; object types e.g., Excel/Word/Visio/Equation) `[D]`
- [ ] P2 Signature Line `[D]`

### 3.10 Symbols
- [ ] P1 Equation: Insert New Equation (Alt+=), gallery of built-in (Area of Circle, Binomial Theorem, Expansion of a Sum, Fourier Series, Pythagorean Theorem, Quadratic Formula, Taylor Expansion, Trig Identity 1/2, Law of Cosines, Circle...), Ink Equation, Equation Tools: Symbols (Basic Math, Greek Letters, Letter-Like, Operators, Arrows, Negated Relations, Scripts, Geometry), Structures (Fraction, Script, Radical, Integral, Large Operator, Bracket, Function, Accent, Limit and Log, Operator, Matrix), Conversions Professional/Linear, Normal Text; LaTeX input (P1)
- [ ] P1 Symbol dialog: Font + Subset, Unicode (hex) input, Recently used, Shortcut key, AutoCorrect... 
- [ ] P2 Emoji picker (OS) 

### 3.11 Media
- [ ] P0 Video: This Device (MP4/H.264+AAC best; WMV, MOV, AVI, MPG, ASF, M4V), Stock Videos `[365]`, Online Video (YouTube/Vimeo/Stream embed codes) 
- [ ] P0 Audio: Audio on My PC, Record Audio (name, record/stop/play), Audio Style: No Style / Play in Background
- [ ] P1 Screen Recording (select area, audio, pointer, Win+Shift+Q; saved as embedded MP4) `[D]`
- [ ] P1 Cameo (live webcam object in slide) `[365]` 
- [ ] P1 Media contextual tabs: see section 10

---

## 4. Draw tab (ink)

- [ ] P1 Select (Lasso Select), Draw with Touch toggle
- [ ] P1 Pens gallery: Pen (Ballpoint, Pencil, Highlighter) with Thickness (0.25-10 mm), Color (theme + standard + Rainbow, Galaxy, Lava, Ocean, Gold, Rose gold, Silver, Bronze, Pastel?), Effects (Rainbow, Galaxy, Lava, Ocean, Gold, Rose Gold, Silver, Bronze); Add Pen
- [ ] P1 Eraser (Stroke Eraser, Small, Medium, Large `[D]`, Point Eraser)
- [ ] P1 Convert: Ink to Shape, Ink to Text, Ink to Math, Ink Replay, Ruler `[D]`, Action pen / Ink Editor
- [ ] P1 Ink Replay (play stroke-by-stroke)
- [ ] P2 Ruler for ink (rotatable; Draw alongside, with protractor)
- [ ] P2 Pressure sensitivity; palm rejection; touch gestures
- [ ] P1 Ink Annotations stored as `ink` objects (can be converted to shapes)

---

## 5. Design tab

### 5.1 Themes
- [ ] P0 Themes gallery (Office Theme [Aptos, 2023+], Office Theme 2013-2022 [Calibri], Facet, Integral, Ion, Ion Boardroom, Organic, Retrospect, Slice, Wisp, Berlin, Circuit, Damask, Droplet, Dividend, Frame, Gallery, Main Event, Mesh, Metropolitan, Parallax, Quotable, Savon, Savon, Basis, Celestial, Badge, Banded, Basis, Crop, Depth, Feathered, Madison, Atlas, Vapor Trail, View, Wood Type, Atlas, RetroSpect, Parcel, Droplet, Headlines (verify full list - many are version-dependent)) - hover live preview; right-click "Apply to All Slides", "Apply to Selected Slides", "Set as Default Theme", "Add Gallery to Quick Access Toolbar"
- [ ] P1 Browse for Themes (.thmx/.potx/.pptx), Save Current Theme (.thmx)
- [ ] P0 Apply a theme to all slides or selected slides (selected slides create a new master)
- [ ] P1 "Designer" Design Ideas `[365]`

### 5.2 Variants
- [ ] P0 Variants gallery (4 variants of the theme: different color/background combos)
- [ ] P0 Colors: built-in color schemes (Office, Office 2007-2010, Grayscale, Blue Warm, Blue, Blue II, Blue Green, Green, Green Yellow, Yellow, Yellow Orange, Orange, Orange Red, Red Orange, Red, Red Violet, Violet, Violet II, Median, Paper, Marquee, Slipstream, Aspect + more), Customize Colors (12 slots: Text/Background Dark 1, Light 1, Dark 2, Light 2, Accent 1-6, Hyperlink, Followed Hyperlink; name; Save; Reset), Reset Slide Theme Colors
- [ ] P0 Fonts: built-in font schemes (Office [Aptos Display / Aptos], Office 2013-2022 [Calibri Light / Calibri], Office 2007-2010 [Calibri / Cambria], Arial, Arial Black-Arial, Arial Narrow-Arial, Century Gothic-Century Gothic, Corbel, Candara, Calibri-Calibri, Cambria-Calibri, Constantia-Corbel, Franklin Gothic, Georgia-Garamond, Gill Sans MT, Impact-Arial, Lucida, Rockwell, Tw Cen MT, Verdana, Trebuchet MS, Segoe, Garamond, Century Schoolbook, Tw Cen MT Condensed, etc.), Customize Fonts (Heading font, Body font; name)
- [ ] P1 Effects: built-in effect schemes (Office, Office 2007-2010, Subtle, Moderate, Intense, Glossy, Grunge Texture, Paper, Gradient/Blue Gradient? etc.)
- [ ] P1 Background Styles: 12 styles (Style 1-12: 4 columns x 3 rows of Light1/Dark1/Light2/Dark2/Accent tinted solid & gradient & intensified), Format Background..., Reset Slide Background
- [ ] P1 Hide Background Graphics (checkbox, per slide in Format Background pane)

### 5.3 Customize
- [ ] P0 Slide Size: Standard (4:3), Widescreen (16:9), Custom Slide Size...; dialog: Slides sized for (list below), Width, Height, Number slides from, Orientation Slides (Portrait/Landscape) / Notes, Handouts & Outline; Maximize vs Ensure Fit when scaling content
- [ ] P0 Format Background pane: Fill (Solid fill, Gradient fill, Picture or texture fill, Pattern fill, Automatic), color, transparency, gradient stops (type linear/radial/rectangular/path, direction, angle, stop position, color, transparency, brightness, Rotate with shape), picture source (File, Clipboard, Online), Texture picker, Tile picture as texture (offsets X/Y, scale X/Y, alignment, mirror type), Picture Corrections/Color/Artistic effects, Offset left/right/top/bottom, Pattern (48 presets with Foreground/Background color), Apply to All, Reset Background, Hide background graphics
- [ ] P2 Design Ideas / Designer pane `[365]`

---

## 6. Transitions tab

### 6.1 Preview
- [ ] P0 Preview button (play transition)

### 6.2 Transition to This Slide (gallery) - effect + options
**Subtle** (P0 for first half)
- [ ] P0 None
- [ ] P0 Morph (Options: Objects, Words, Characters)
- [ ] P0 Fade (Options: Smoothly, Through Black)
- [ ] P0 Push (Options: From Bottom, From Left, From Right, From Top)
- [ ] P0 Wipe (From Bottom, Left, Right, Top, Bottom-Left, Bottom-Right, Top-Left, Top-Right)
- [ ] P1 Split (Vertical In, Vertical Out, Horizontal In, Horizontal Out)
- [ ] P1 Reveal (Smoothly From Left/Right, Through Black From Left/Right)
- [ ] P1 Random Bars (Vertical, Horizontal)
- [ ] P1 Shape (Circle, Diamond, Plus, Round? (Circle/Diamond/Plus/Triangle? ) Out/In variants)
- [ ] P1 Uncover (From Bottom/Left/Right/Top + diagonals)
- [ ] P1 Cover (From Bottom/Left/Right/Top + diagonals)
- [ ] P2 Flash (On Click)

**Exciting** (P2 mostly)
- [ ] P2 Fall Over (Left, Right)
- [ ] P2 Drape (Left, Right)
- [ ] P2 Curtains
- [ ] P2 Wind (Right, Left)
- [ ] P2 Prestige
- [ ] P2 Fracture
- [ ] P2 Crush
- [ ] P2 Peel Off (Left, Right)
- [ ] P2 Page Curl (Double Left, Double Right, Single Left, Single Right)
- [ ] P2 Airplane (Left, Right)
- [ ] P2 Origami (Left, Right)
- [ ] P1 Dissolve
- [ ] P2 Checkerboard (Across, Down)
- [ ] P2 Blinds (Vertical, Horizontal)
- [ ] P2 Clock (Clockwise, Counterclockwise, Wedge)
- [ ] P2 Ripple (Center, From Top-Left, Top-Right, Bottom-Left, Bottom-Right)
- [ ] P2 Honeycomb
- [ ] P2 Glitter (Diamonds from Left/Right/Top/Bottom, Hexagons from Left/Right/...)
- [ ] P2 Vortex (Left, Right, Top, Bottom)
- [ ] P2 Shred (Strips In/Out, Particles In/Out)
- [ ] P2 Switch (Left, Right)
- [ ] P2 Flip (Left, Right)
- [ ] P2 Gallery (From Left/Right)
- [ ] P2 Cube (From Bottom/Left/Right/Top)
- [ ] P2 Doors (Vertical, Horizontal)
- [ ] P2 Box (From Bottom/Left/Right/Top)
- [ ] P1 Zoom (In, Out)
- [ ] P2 Random (random transition)

**Dynamic Content** (apply to slide content, not background)
- [ ] P2 Pan (Left, Right, Up, Down)
- [ ] P2 Ferris Wheel (Left, Right)
- [ ] P2 Conveyor (Left, Right)
- [ ] P2 Rotate (Left, Right)
- [ ] P2 Window (Vertical, Horizontal)
- [ ] P2 Orbit (Left, Right)
- [ ] P2 Fly Through (In, Out, In with Bounce, Out with Bounce)

- [ ] P1 Effect Options dropdown (context sensitive per transition)
- [ ] P2 Transition rendering with 3D (WebGL / CSS 3D) for Cube, Doors, Box, Flip, Gallery, Page Curl

### 6.3 Timing
- [ ] P0 Sound dropdown: [No Sound], [Stop Previous Sound], Other Sound..., built-ins (Applause, Arrow, Bomb, Breeze, Camera, Cash Register, Chime, Click, Coin, Drum Roll, Explosion, Hammer, Laser, Push, Suction, Throw, Typewriter, Vacuum, Voltage, Whoosh, Wind); Loop Until Next Sound
- [ ] P0 Duration (spinner; default per transition, e.g. 0.7 s / 2.0 s / 1.0 s; 00.01-59.00 s)
- [ ] P0 Apply To All
- [ ] P0 Advance Slide: On Mouse Click (checkbox), After (hh:mm:ss spinner) - both may be combined
- [ ] P1 Transition indicator: star icon beneath slide thumbnail (click to preview)
- [ ] P1 Slide timing from Rehearse Timings stored in transition `advTm`

---

## 7. Animations tab

### 7.1 Preview
- [ ] P0 Preview (button + Auto Preview option)

### 7.2 Animation gallery
**Entrance** (green): P0 Appear, Fade, Fly In, Float In, Split, Wipe, Shape, Wheel, Random Bars, Grow & Turn, Zoom, Swivel, Bounce; More Entrance Effects dialog:
- [ ] P0 Basic: Appear, Blinds, Box, Checkerboard, Circle, Crawl In, Diamond, Dissolve In, Fly In, Peek In, Plus, Random Bars, Split, Strips, Wedge, Wheel, Wipe, Random Effects
- [ ] P1 Subtle: Fade, Expand, Zoom
- [ ] P1 Moderate: Basic Zoom, Center Revolve, Compress, Float Down, Float Up, Grow & Turn, Rise Up, Spinner, Stretch, Swivel
- [ ] P2 Exciting: Basic Swivel, Boomerang, Bounce, Credits, Curve Up, Drop, Flip, Float, Pinwheel, Spiral In, Whip

**Emphasis** (yellow): P1 Pulse, Color Pulse, Teeter, Spin, Grow/Shrink, Desaturate, Darken, Lighten, Transparency, Object Color, Complementary Color, Line Color, Fill Color; dialog:
- [ ] P1 Basic: Fill Color, Font Color, Grow/Shrink, Line Color, Spin, Transparency, Bold Flash
- [ ] P1 Subtle: Change Fill Color, Change Font Color, Change Font Size, Change Font Style, Change Line Color, Complementary Color, Complementary Color 2, Contrasting Color, Darken, Desaturate, Lighten, Object Color, Pulse, Color Pulse, Teeter, Transparency
- [ ] P2 Moderate: Brush On Color, Grow With Color, Style Emphasis? , Underline, Wave, Blast, Bold Reveal, Flicker, Flash Bulb, Shimmer, Wave
- [ ] P2 Exciting: Blast, Bold Flash, Bold Reveal, Brush on Underline, Flicker, Flash Bulb, Grow with Color, Shimmer, Teeter, Spin, Wave

**Exit** (red): P0 Disappear, Fade, Fly Out, Float Out, Split, Wipe, Shape, Wheel, Random Bars, Shrink & Turn, Zoom, Swivel, Bounce; dialog mirrors entrance (Basic: Blinds, Box, Checkerboard, Circle, Crawl Out, Diamond, Disappear, Dissolve Out, Flash Once, Peek Out, Plus, Random Bars, Split, Strips, Wedge, Wheel, Wipe; Subtle: Collapse, Fade, Zoom? ; Moderate: Basic Zoom, Center Revolve, Collapse, Float Down, Float Up, Shrink & Turn, Sink Down, Spinner, Stretchy, Unfold, Swivel; Exciting: Basic Swivel, Boomerang, Bounce, Credits, Curve Down, Drop, Flip, Float, Pinwheel, Spiral Out, Whip)

**Motion Paths** (P0 for Lines/Arcs/Turns/Custom; others P2):
- [ ] P0 Lines (Down, Up, Left, Right, Diagonal Down Right/Up Right...), Arcs (Down, Up, Left, Right), Turns (Down, Up, Left, Right, Diagonal), Custom Path (freeform draw), Circle, Diamond, Equal Triangle, Football, Heart, Hexagon, Octagon, Parallelogram, Pentagon, Right Triangle, Square, Star 4/5/6/8 point, Trapezoid, Teardrop, Sine Wave, Spiral, Zigzag, Bounce Left/Right, Curvy Left/Right, Decaying Wave, Figure 8 Four, Heartbeat, Inverted Square/Triangle, Neutron, Peanut, Pentagon, Plus, Pointy Star, S Curve 1/2, Swoosh, etc.
- [ ] P1 Path edit: Edit Points, Reverse Path Direction, Lock/Unlock; start/end markers (green/red arrows), path scale handles

- [ ] P1 Effect Options (context sensitive): Direction (From Bottom/Left/Right/Top + diagonals; In/Out; Horizontal/Vertical), Sequence (As One Object, All at Once, By Paragraph [by level 1-5], By Word `[D]`, By Letter `[D]`), Shapes (Box, Circle, Diamond, Plus; In/Out), Spokes (1, 2, 3, 4, 8 for Wheel), Amount (Grow/Shrink sizes), Color, Path (Lock, Unlock, Reverse)
- [ ] P1 Add Animation (multiple animations per object), More Effects dialogs
- [ ] P1 Anim. Preview indicator: numbered tags (1, 2, ...) next to objects; star icon on thumbnail; color coded green/yellow/red/path

### 7.3 Advanced Animation
- [ ] P0 Animation Pane (Alt+0? / View: lists effects in order with timeline bars; Play From/Play All; reorder drag; right-click menu; Hide Advanced Timeline; Seconds / Zoom; expand contracted items (paragraph groups))
- [ ] P1 Trigger: On Click Of (select object), On Bookmark (media bookmarks)
- [ ] P1 Animation Painter (Alt+Shift+C / V; double-click sticky)
- [ ] P1 Add Animation (dropdown)

### 7.4 Timing
- [ ] P0 Start: On Click, With Previous, After Previous
- [ ] P0 Duration (0.01-59 s; speed presets Very Fast 0.5 / Fast 1 / Medium 2 / Slow 3 / Very Slow 5 s)
- [ ] P0 Delay
- [ ] P1 Reorder Animation: Move Earlier / Move Later
- [ ] P1 Effect Options dialog (Effect tab: Settings, Sound (+ volume), After animation (Don't Dim, color dim, Hide After Animation, Hide on Next Mouse Click), Animate text (All at once, By word, By letter; % delay between); Timing tab: Start, Delay, Duration, Repeat (None, 2, 3, 4, 5, 10, Until Next Click, Until End of Slide), Rewind when done playing, Triggers (Animate as part of click sequence, Start effect on click of, Start effect on bookmark); Text Animation tab: Group text (As One Object, All Paragraphs At Once, By 1st-5th level paragraphs), Automatically after N s, Animate attached shape, In reverse order)
- [ ] P1 Smooth Start / Smooth End / Bounce End / Auto-reverse (Timing options in Effect dialog)
- [ ] P1 Chart animation: By Series, By Category, By Element in Series / Category; Start animation by drawing the chart background
- [ ] P1 SmartArt animation: As One Object, All At Once, One by One, By Branch One by One, By Level At Once, By Level One by One
- [ ] P2 Media animations: Play, Pause, Stop (trigger bookmarks)
- [ ] P1 Morph transition automatically matching named objects (`!!name` convention) 

---

## 8. Slide Show tab

### 8.1 Start Slide Show
- [ ] P0 From Beginning (F5)
- [ ] P0 From Current Slide (Shift+F5)
- [ ] P1 Present Online (Office Presentation Service / Teams) `[D/365]`
- [ ] P1 Custom Slide Show: Custom Shows..., New (name, add/remove/reorder slides), Edit, Remove, Copy, Show
- [ ] P1 Present in Teams / Present Live (audience Q&A, live captions/subtitles translate) `[365]`
- [ ] P1 Cameo / Always Use Subtitles / Presenter Coach (rehearse with coaching) `[365]`

### 8.2 Set Up
- [ ] P1 Set Up Slide Show dialog: Show type (Presented by a speaker (full screen), Browsed by an individual (window), Browsed at a kiosk (full screen)); Show options (Loop continuously until Esc, Show without narration, Show without animation, Disable hardware graphics acceleration, Pen color, Laser pointer color, Highlighter color); Show slides (All, From/To, Custom show); Advance slides (Manually, Using timings if present); Multiple monitors (Slide show monitor, Resolution, Use Presenter View)
- [ ] P0 Hide Slide (toggle)
- [ ] P1 Rehearse Timings (Rehearsal toolbar: Next, Pause, Slide time, Repeat, Total time; save timings prompt) `[D]`
- [ ] P1 Record Slide Show: From Beginning / From Current Slide; Clear (Timing on current/all, Narration on current/all); record narration + ink + laser pointer + camera; Recording toolbar (Record, Stop, Replay, Mic, Camera, Notes, Clear); export to video
- [ ] P1 Play Narrations / Use Timings / Show Media Controls checkboxes
- [ ] P1 Subtitles: Always Use Subtitles, Subtitle Settings (spoken language, subtitle language, position (Top/Bottom Overlay/Above/Below Slide), use mic)
- [ ] P1 Monitors: Monitor dropdown (Automatic / Primary / Display 2...), Use Presenter View checkbox

### 8.3 Slide show playback (runtime)
- [ ] P0 Full-screen playback with scaling (letterbox), animation + transition engine, click/keyboard/touch advance
- [ ] P0 Navigation: Next/Previous, Go to slide number (type number + Enter), First/Last (Home/End), Black screen (B or .), White screen (W or ,), Show/hide ink (Ctrl+M), Pause/resume auto (S or +), End show (Esc/-), Show taskbar (Ctrl+T), Switch to another app (Alt+Tab), Erase annotations (E), Show all slides (Ctrl+S "All Slides" dialog), Return to hidden slide (H), Custom show via right-click
- [ ] P0 Right-click menu in show: Next, Previous, Last Viewed, Go to Slide (list incl. hidden in parentheses), Custom Show, Screen (Black, White, Show Presenter View, Show Taskbar, Switch Programs, Duplicate Slide `[D]`), Show Presenter View, Pointer Options (Arrow, Pen, Laser Pointer, Highlighter, Eraser, Erase All Ink on Slide, Ink Color, Arrow Options: Automatic / Visible / Hidden), Help, Pause, End Show
- [ ] P1 Popup toolbar bottom-left: Previous, Pen/Laser/Highlighter menu, Slide thumbnails grid, Zoom into slide (magnifier), More (3-dots), Next
- [ ] P1 Laser pointer: Ctrl+Left-drag or hold Ctrl and click; Pen: Ctrl+P; Arrow: Ctrl+A; Eraser: Ctrl+E; Highlighter: Ctrl+I; ink retained as annotations on exit (prompt Keep/Discard)
- [ ] P1 Zoom into slide (magnifier), Zoom In/Out `[W]`
- [ ] P1 Closed captions/live subtitles (Alt+? / J in web)
- [ ] P2 Kiosk mode (loop, no mouse advance, hyperlinks only)
- [ ] P2 Mouse-wheel scroll to navigate

### 8.4 Presenter View
- [ ] P0 Current slide pane, next slide preview (with animation step), speaker notes (scrollable, font size A+/A-, Ctrl+scroll), elapsed time clock + pause/reset, current time of day
- [ ] P1 Slide thumbnails/navigator (See all slides), Zoom, Pen/Laser/Highlighter, Black/Unblack screen, Subtitles toggle, Display Settings (Swap Presenter View and Slide Show, Duplicate Slide Show, Show Taskbar, Display Settings, Show Slide Show Tabs, Show Ink), More options (...), End Slide Show
- [ ] P1 Resizable panes (dividers), Next/previous buttons, slide number "Slide 3 of 25", animation indicator (next step text)
- [ ] P1 Cross-window sync in browser (BroadcastChannel / popup window for audience on second display via Window Management API)
- [ ] P2 Presenter Coach, Speaker coach pacing/filler words/inclusiveness `[365]`
- [ ] P2 Live audience view link (Present live), QR code join 

---

## 9. Review tab

- [ ] P0 Spelling (F7): Spelling pane with Ignore / Ignore All / Change / Change All / Add to dictionary / suggestions; red wavy underline as-you-type; right-click suggestions; language-specific dictionaries
- [ ] P1 Editor pane (Spelling, Grammar, Refinements, Clarity) `[365]`; Check Spelling as You Type setting
- [ ] P1 Thesaurus (Shift+F7) / Synonyms right-click
- [ ] P1 Smart Lookup / Search / Define (Insights)
- [ ] P1 Translate: Translate Selection, Translate Slide / Translate Document, Mini Translator `[W]`
- [ ] P1 Language: Set Proofing Language (per selection; Do not check spelling; Detect automatically), Language Preferences
- [ ] P1 Check Accessibility (Accessibility Checker pane: Errors (missing alt text, no slide title, table without header row, merged/split cells, blank table rows/cols, duplicate slide titles), Warnings (reading order, low contrast text, hard-to-read text contrast, video missing captions, repeated blank characters), Tips (non-descriptive hyperlink text, layout checks); Intelligent Services; per-issue fix; Keep accessibility checker running while I work) 
- [ ] P1 Alt Text pane (Describe image; Mark as decorative; Generate for me `[365]`)
- [ ] P1 Reading Order pane (reorder objects for screen readers; mirrors Selection Pane)
- [ ] P0 Comments: New Comment, Delete (Delete / Delete All Comments in Presentation / Current Slide / by Author), Previous, Next, Show Comments (toggle pane); markup display
- [ ] P2 Compare / Accept / Reject / Previous / Next / End Review (merge versions) `[D]`
- [ ] P2 Hide Ink / Show Ink; Ink Annotations toggle
- [ ] P2 Protect: Restrict Permissions, Mark as Final, Check Compatibility
- [ ] P1 Notes toggle? (Notes button is under View/Status bar)

---

## 10. View tab

### 10.1 Presentation Views
- [ ] P0 Normal (Ctrl? Alt+W,L): Thumbnail pane (left), Slide pane (center), Notes pane (below), optional Comments pane (right)
- [ ] P1 Outline View (Alt+W,O): text-only outline of titles and body levels; typing creates slides; Tab/Shift+Tab promote/demote; Alt+Shift+Up/Down move; Expand/Collapse; Show Text Formatting; Show Slide Icons; thumbnails with slide icon
- [ ] P0 Slide Sorter: grid of thumbnails, zoom slider, drag-to-reorder, sections as collapsible bands, transition and animation icons, hidden slide dim and slashed number, drag copy with Ctrl
- [ ] P1 Notes Page: page with slide image + notes area; zoom; edit notes text with formatting; header/footer from notes master
- [ ] P0 Reading View: windowed preview play with status bar navigation (Prev/Next, Menu, back to Normal)

### 10.2 Master Views
- [ ] P0 Slide Master (view and tab: Slide Master tab opens; see section 16)
- [ ] P1 Handout Master (Handout Master tab: Page Setup / Handout Orientation, Slide Size, Slides per page 1,2,3,4,6,9, Slide Order, placeholders: Header, Date, Footer, Page Number, Background Styles, themes)
- [ ] P1 Notes Master (placeholders: Header, Date, Slide Image, Notes body, Footer, Slide Number; Notes Page Orientation; Slide Size; Background Styles; Fonts/Colors/Effects)

### 10.3 Show
- [ ] P0 Ruler (horizontal+vertical; units inches/cm; tab stops; indents)
- [ ] P0 Gridlines (Shift+F9; spacing 1/12 to 1/2 in, "Snap objects to grid", "Display grid on screen")
- [ ] P0 Guides (Alt+F9; two default center guides; drag to add (Ctrl+drag to duplicate); drag off to remove; right-click Add Vertical/Horizontal Guide, Snap to Grid, Smart Guides toggle; Grid and Guides dialog (Snap objects to grid, Snap to other objects, Display grid on screen, Grid spacing, Display drawing guides on screen, Set as default, Display smart guides when shapes are aligned))
- [ ] P0 Smart guides (dynamic alignment lines, spacing indicators, equal-distance guides)
- [ ] P1 Notes (toggle notes pane) / Comments pane toggle
- [ ] P1 Slide Navigator? (thumbnail pane toggles via drag), Reading Pane? 

### 10.4 Zoom
- [ ] P0 Zoom dialog (Fit, 400/300/200/100/66/50/33/25%, Percent) 
- [ ] P0 Fit to Window (Ctrl+Alt+O), Zoom slider in status bar (10%-400%), Zoom In/Out buttons, Ctrl+mouse-wheel zoom, pinch zoom, Pan with Space/hand tool (P1)

### 10.5 Color/Grayscale
- [ ] P1 Color (default), Grayscale, Black and White modes; Grayscale/BW tab with per-object settings (Automatic, Grayscale, Light Grayscale, Inverse Grayscale, Gray with White Fill, Black with Grayscale Fill, Black with White Fill, Black, White, Don't Show); Back to Color View

### 10.6 Window
- [ ] P1 New Window (second window of same presentation)
- [ ] P1 Arrange All, Cascade, Move Split (divide panes using keyboard), Switch Windows
- [ ] P2 Immersive/Full Screen (Ctrl+F1 for ribbon), Slide Show tab switch 

### 10.7 Macros
- [ ] P2 Macros (Alt+F8), Record Macro, VBA editor `[D]`

### 10.8 Other View items
- [ ] P1 Immersive Reader `[W]` / Learning Tools
- [ ] P1 Show Header/Footer? (none)
- [ ] P2 Slide Library / Sections view in Sorter; Pane visibility: Thumbnail resize (drag splitter), Notes pane resize, Selection pane, Animation pane, Format pane docking

---

## 11. Table (contextual tabs)

### Table Design
- [ ] P0 Table Style Options checkboxes: Header Row, Total Row, Banded Rows, First Column, Last Column, Banded Columns
- [ ] P0 Table Styles gallery (see 11.1), Clear Table
- [ ] P0 Shading (fill color incl. Table Background), Borders (All, Outside, Inside, Top/Bottom/Left/Right, Inside H/V, Diagonal Down/Up, No Border), Border style (Pen Style), Pen Weight (1/4 to 6 pt), Pen Color, Draw Table, Eraser
- [ ] P1 Effects: Cell Bevel, Shadow, Reflection
- [ ] P1 WordArt Styles (text fill/outline/effects), Quick Styles

### Table Layout
- [ ] P0 Select (Table, Column, Row, Cell), View Gridlines
- [ ] P0 Delete (Columns, Rows, Table), Insert Above, Insert Below, Insert Left, Insert Right
- [ ] P0 Merge Cells, Split Cells (columns/rows), Split Table (P2)
- [ ] P0 Cell Size: Height, Width, Distribute Rows, Distribute Columns, AutoFit (n/a)
- [ ] P0 Alignment: Align Left/Center/Right, Top/Center/Bottom; Text Direction; Cell Margins (Normal 0.05/0.1, None, Narrow, Wide, Custom)
- [ ] P1 Table Size: Height, Width, Lock Aspect Ratio
- [ ] P1 Arrange: Bring Forward/Send Backward/Selection Pane/Align/Rotate (rotate disabled for tables)
- [ ] P1 Alt Text for table
- [ ] P0 Table interactions: Tab to next cell (adds row at end), drag column/row borders, drag-select cells, shift-click range, drag to reorder rows/columns (no), Ctrl+Tab for tab char, paste from Excel, convert to shape image, right-click mini toolbar
- [ ] P1 Right-click table menu: Cut/Copy/Paste options, Insert (Columns Left/Right, Rows Above/Below), Delete, Select, Split Cells, Distribute Rows/Columns, Borders, Text Direction, Cell Alignment, Table Properties (Alt Text), Format Shape, New Comment

### 11.1 Built-in Table Styles (conceptual; 74 styles)
- [ ] P0 Best Match for Document: Medium Style 2 - Accent 1 (default)
- [ ] P0 Light: Light Style 1/2/3, with None and Accent 1-6 variants (No Style No Grid, Table Grid)
- [ ] P0 Medium: Medium Style 1/2/3/4 each with None + Accent 1-6 (banded fills, header fill, white inner borders)
- [ ] P1 Dark: Dark Style 1/2 each with None + Accent 1-6 variants (dark fills)
- [ ] P1 "Themed Style 1/2" variants (Accent 1-6) 
- [ ] P1 Table Background (Table Style background), Cell shading

---

## 12. Shapes - complete preset list (ECMA `prstGeom`) by PowerPoint gallery category

**Recently Used** (P0)

**Lines** (P0): Line, Line Arrow, Line Arrow: Double, Connector: Elbow, Connector: Elbow Arrow, Connector: Elbow Double-Arrow, Connector: Curved, Connector: Curved Arrow, Connector: Curved Double-Arrow, Curve (bezier), Freeform: Shape, Freeform: Scribble
- [ ] P0 Straight connectors with connection sites that glue to shapes (rerouting when shapes move), elbow with yellow adjust handle, curved connectors
- [ ] P0 Line arrowheads (begin/end): None, Arrow, Stealth Arrow, Diamond, Oval, Open Arrow + 3 sizes each side; Cap type (Flat/Round/Square), Join type (Round/Bevel/Miter), Compound type (Single, Double, Thick-Thin, Thin-Thick, Triple)

**Rectangles**: Rectangle (rect), Rectangle: Rounded Corners (roundRect), Rectangle: Single Corner Rounded (round1Rect), Rectangle: Top Corners Rounded (round2SameRect), Rectangle: Diagonal Corners Rounded (round2DiagRect), Rectangle: Single Corner Snipped (snip1Rect), Rectangle: Top Corners Snipped (snip2SameRect), Rectangle: Diagonal Corners Snipped (snip2DiagRect), Rectangle: Top Corners, One Rounded and One Snipped (snipRoundRect)
- [ ] P0 rect, roundRect; P1 others

**Basic Shapes**: Text Box, Rectangle*, Oval (ellipse), Isosceles Triangle (triangle), Right Triangle (rtTriangle), Parallelogram, Trapezoid, Diamond, Regular Pentagon (pentagon), Hexagon, Heptagon, Octagon, Decagon, Dodecagon, Pie (pie), Chord (chord), Teardrop, Frame (frame), Half Frame (halfFrame), L-Shape (corner), Diagonal Stripe (diagStripe), Cross (plus), Plaque, Can (can), Cube (cube), Bevel (bevel), Donut (donut), "No Symbol" (noSmoking), Block Arc (blockArc), Folded Corner (foldedCorner), Smiley Face (smileyFace), Heart (heart), Lightning Bolt (lightningBolt), Sun (sun), Moon (moon), Cloud (cloud), Arc (arc), Double Bracket (bracketPair), Double Brace (bracePair), Left Bracket, Right Bracket, Left Brace, Right Brace
- [ ] P0 Oval, Triangle, Right Triangle, Diamond, Pentagon, Hexagon, Octagon, Cross, Heart, Smiley, Sun, Moon, Cloud, Lightning Bolt, Arc, Brackets/Braces
- [ ] P1 Parallelogram, Trapezoid, Heptagon, Decagon, Dodecagon, Pie, Chord, Teardrop, Frame, Half Frame, L-Shape, Diagonal Stripe, Plaque, Can, Cube, Bevel, Donut, No Symbol, Block Arc, Folded Corner

**Block Arrows**: Arrow: Right, Left, Up, Down, Left-Right, Up-Down, Quad (4-way), Left-Right-Up (leftRightUpArrow), Bent (bentArrow), U-Turn, Left-Up, Bent-Up, Curved Right/Left/Up/Down, Striped Right, Notched Right, Pentagon (homePlate), Chevron, Right Arrow Callout, Left Arrow Callout, Up Arrow Callout, Down Arrow Callout, Left-Right Arrow Callout, Up-Down Arrow Callout, Quad Arrow Callout, Circular Arrow
- [ ] P0 Right/Left/Up/Down/Left-Right/Up-Down arrows, Chevron, Pentagon arrow; P1 rest

**Equation Shapes**: Plus (mathPlus), Minus (mathMinus), Multiply (mathMultiply), Divide (mathDivide), Equal (mathEqual), Not Equal (mathNotEqual)
- [ ] P2 all six

**Flowchart** (28): Process, Alternate Process, Decision, Data, Predefined Process, Internal Storage, Document, Multidocument, Terminator, Preparation, Manual Input, Manual Operation, Connector, Off-page Connector, Card, Punched Tape, Summing Junction, Or, Collate, Sort, Extract, Merge, Stored Data, Delay, Sequential Access Storage, Magnetic Disk, Direct Access Storage, Display
- [ ] P0 Process, Alternate Process, Decision, Data, Terminator, Document, Predefined Process, Connector, Off-page Connector; P1 rest

**Stars and Banners**: Explosion 1 (irregularSeal1), Explosion 2, Star: 4 Points, 5, 6, 7, 8, 10, 12, 16, 24, 32 Points; Ribbon: Tilted Up, Ribbon: Tilted Down, Ribbon: Curved and Tilted Up/Down (ellipseRibbon, ellipseRibbon2), Banner: Curved? -> Scroll: Vertical, Scroll: Horizontal, Wave, Double Wave
- [ ] P0 Star 5-point; P1 other stars; P2 explosions, ribbons, scrolls, waves

**Callouts**: Speech Bubble: Rectangle (wedgeRectCallout), Speech Bubble: Rectangle with Corners Rounded (wedgeRoundRectCallout), Speech Bubble: Oval (wedgeEllipseCallout), Thought Bubble: Cloud (cloudCallout), Callout: Line (borderCallout1), Callout: Bent Line (borderCallout2), Callout: Double Bent Line (borderCallout3), Callout: Line with Accent Bar (accentCallout1/2/3), Callout: Line with No Border (callout1/2/3), Callout: Bent Line with Accent Bar and Border (accentBorderCallout1/2/3)
- [ ] P0 Rectangle/Rounded/Oval speech bubbles with draggable tail; P1 line callouts; P2 rest

**Action Buttons**: Back or Previous, Forward or Next, Beginning, End, Home, Information, Return, Movie, Document, Sound, Help, Custom (each opens Action Settings dialog)
- [ ] P2 all

**Shape editing features**
- [ ] P0 Yellow adjustment handles (corner radius, arrowhead size, star inner radius, etc.) per preset
- [ ] P0 White resize handles (8), rotation handle (circular arrow), Shift = aspect/angle snap 15 deg, Ctrl = from center, Alt = disable snap
- [ ] P1 Edit Points (Freeform conversion): vertex handles, Add/Delete Point, Start New Path, Close Path, Open Path, Smooth Point, Straight Point, Corner Point, Break Apart, Reverse path direction
- [ ] P1 Change Shape (swap preset keeping formatting), Merge Shapes: Union, Combine, Fragment, Intersect, Subtract `[D]/W partial`
- [ ] P1 Freeform builder: click polygon, click-drag curves, Scribble freehand; Double-click or Esc to finish
- [ ] P1 Text in shape: type directly, shape text rect varies by preset geometry (inset), autofit modes
- [ ] P1 Lock aspect ratio, Lock position (`[365]`)
- [ ] P1 Shape default style: theme "Intense? " -> default shape = accent1 fill, darker 1-2pt? outline (2013+: no shadow, accent1 fill, 1pt accent1 shade 15% line; 2023: same with 0.75pt)

---

## 13. Shape Format / WordArt / Text effects (contextual)

### Shape Format tab
- [ ] P0 Insert Shapes: gallery, Edit Shape (Change Shape, Edit Points, Convert to Freeform), Text Box, Merge Shapes
- [ ] P0 Shape Styles gallery + Shape Fill/Outline/Effects + Format Shape dialog launcher
- [ ] P1 WordArt Styles gallery: Quick Styles (Fill: Black/Blue-Gray/Blue/Gold/Green/Orange/Purple/Red, Outline etc.; 15 styles per row, theme-based: "Fill: Black, Text color 1; Shadow", "Fill: Blue, Accent color 1; Shadow", "Fill: White; Outline: Blue, Accent color 1; Glow: Blue, Accent color 1", "Fill: Gray, Accent color 3; Sharp Bevel", "Gradient Fill: Gray", "Fill: Black, Text color 1; Outline: White, Background color 1; Hard Shadow: Blue, Accent color 1", "Gradient Fill: Blue/Red", "Fill: White; Outline: Orange, Accent color 2; Shadow", etc.; ~20 presets in 3 rows), Clear WordArt
- [ ] P0 Text Fill (colors, picture, gradient, texture), Text Outline (color, weight, dashes), Text Effects (Shadow, Reflection, Glow, Bevel [text], 3-D Rotation, Transform: No Transform; Follow Path: Arch Up/Down, Circle, Button; Warp: Square, Triangle, Triangle Inverted, Chevron Up/Down, Ring Inside/Outside, Arch Up/Down (Pour), Button (Pour), Curve Up/Down, Can Up/Down, Wave 1/2, Double Wave 1/2, Inflate, Deflate, Inflate Bottom/Top, Deflate Bottom/Top, Deflate-Inflate, Deflate-Inflate-Deflate, Fade Right/Left/Up/Down, Slant Up/Down, Cascade Up/Down) - 40 Transform presets (P2 for rendering)
- [ ] P1 Accessibility: Alt Text
- [ ] P0 Arrange group: Bring Forward (dropdown: Bring to Front), Send Backward (dropdown: Send to Back), Selection Pane, Align (see below), Group (Group/Regroup/Ungroup), Rotate (see below)
- [ ] P0 Size group: Height, Width (spinners 0-56in), Format Shape pane launcher (Size & Properties: Size (height, width, rotation, scale H/V, lock aspect ratio, relative to original picture size), Position (horizontal, vertical, from Top Left Corner / Center), Text Box (see 2.4), Alt Text (title, description, decorative))

### Arrange details
- [ ] P0 Align: Align Left, Align Center, Align Right, Align Top, Align Middle, Align Bottom, Distribute Horizontally, Distribute Vertically, Align to Slide, Align Selected Objects
- [ ] P0 Group (Ctrl+G), Ungroup (Ctrl+Shift+G), Regroup (Ctrl+Shift+J); nested groups; edit shape inside group by click-click
- [ ] P0 Order: Bring to Front, Send to Back, Bring Forward, Send Backward; (web: Ctrl+], Ctrl+[)
- [ ] P0 Rotate: Rotate Right 90, Rotate Left 90, Flip Vertical, Flip Horizontal, More Rotation Options (angle); Alt+arrow = 15 deg step
- [ ] P0 Nudge with arrow keys (1/12 in ≈ grid), Ctrl+Arrow for fine nudge (1 px), Shift+Arrow resize (macOS) / Shift+Alt+arrow
- [ ] P0 Multi-select (Shift/Ctrl-click, marquee drag, Ctrl+A) with shared bounding box handles, group-like transform, mixed values in format pane
- [ ] P1 Snap-to-shape, snap-to-guides, Alt to disable snap; Format Painter between shapes

### Format Shape pane (task pane)
- [ ] P0 Shape Options > Fill & Line (Fill: No fill / Solid / Gradient / Picture or texture / Pattern / Slide background fill; Line: No line / Solid / Gradient; Color, Transparency, Width, Compound type, Dash type, Cap type, Join type, Begin/End arrow type & size, Round/Sketch)
- [ ] P1 Effects (Shadow: Presets, Color, Transparency, Size, Blur, Angle, Distance; Reflection: preset, transparency, size, blur, distance; Glow: color, size, transparency; Soft Edges: size; 3-D Format: Bevel top/bottom width/height, Depth, Contour, Surface Material (Matte, Plastic, Metal, Wireframe, Dark Edge, Flat, Soft Edge, Clear, Powder, Translucent Powder, Warm Matte, Soft Metal, Subtle Matte, Metal), Lighting (Neutral, Warm, Cool, Flat, Mix, Sunrise, Three Point, Balanced, Soft, Harsh, Flood, Contrasting, Morning, Sunset, Chilly, Freezing, Flat, Glow, Bright Room), Angle; 3-D Rotation: X/Y/Z, Perspective, Keep text flat, Distance from ground; Artistic Effects (for pictures))
- [ ] P1 Size & Properties (Size, Position, Text Box, Alt Text)
- [ ] P1 Text Options (Text Fill & Outline, Text Effects, Text Box)
- [ ] P1 Dockable / floating pane; remembers last tab

---

## 14. SmartArt

### Insert SmartArt dialog: categories
- [ ] P1 All; List (Basic Block List, Vertical Bullet List, Horizontal Bullet List, Grouped List, Stacked List, Vertical Box List, Lined List, Table List, Trapezoid List, Pyramid List, Square Accent List, Picture Caption List, etc. ~40); Process (Basic Process, Accent Process, Alternating Flow, Continuous Block Process, Increasing Arrows Process, Basic Chevron Process, Closed Chevron, Chevron List, Step Up Process, Segmented Process, Basic Timeline, Circle Accent Timeline, Basic Bending Process, Circular Bending Process, Repeating Bending Process, Equation, Vertical Process, etc.); Cycle (Basic Cycle, Text Cycle, Block Cycle, Nondirectional Cycle, Continuous Cycle, Multidirectional Cycle, Segmented Cycle, Basic Pie, Radial Cycle, Gear, Basic Radial, Cycle Matrix, Diverging Radial...); Hierarchy (Organization Chart, Name and Title Organization Chart, Half Circle Organization Chart, Circle Picture Hierarchy, Hierarchy, Labeled Hierarchy, Table Hierarchy, Horizontal Hierarchy, Horizontal Multi-Level Hierarchy, Architecture Layout...); Relationship (Balance, Funnel, Gear, Arrow Ribbon, Opposing Arrows, Converging Arrows/Radial, Diverging Arrows/Radial, Basic Venn, Linear Venn, Stacked Venn, Target List, Radial Venn, Counterbalance Arrows, Plus and Minus, Interconnected Block Process...); Matrix (Basic Matrix, Titled Matrix, Grid Matrix, Cycle Matrix); Pyramid (Basic Pyramid, Inverted Pyramid, Pyramid List, Segmented Pyramid); Picture (Picture Accent List, Bending Picture Caption, Picture Strips, Circular Picture Callout, Vertical Picture List, Picture Lineup, Titled Picture Accent List, Picture Grid...); Office.com
- [ ] P1 SmartArt Design tab: Add Shape (After/Before/Above/Below/Assistant), Add Bullet, Text Pane (type outline text; Tab/Shift+Tab demote/promote), Promote, Demote, Right to Left, Move Up/Down, Layout gallery, Change Colors (Colorful, Primary Theme Colors, Accent 1-6 variants), SmartArt Styles (Simple Fill, Subtle/Moderate/Intense Effect, Polished, Inset, Cartoon, Powder, Brick Scene, Flat Scene, Metallic Scene, Sunset Scene, Birds Eye Scene, 3-D), Reset Graphic, Convert to Text, Convert to Shapes
- [ ] P1 SmartArt Format tab: Shapes (Larger, Smaller, Edit in 2-D), Shape Styles, WordArt, Arrange, Size
- [ ] P2 Full SmartArt layout engine (algorithmic layout defs: linear, snake, cycle, hierarchy, pyramid, composite, connector); practical MVP: implement 8-10 popular layouts (Basic Block List, Vertical Bullet List, Basic Process, Basic Cycle, Org Chart, Basic Venn, Basic Pyramid, Basic Matrix, Chevron Process, Picture list)

---

## 15. Charts

### Chart types (Insert Chart dialog)
- [ ] P0 Column: Clustered Column, Stacked, 100% Stacked, 3-D Clustered/Stacked/100%/3-D Column
- [ ] P0 Line: Line, Stacked, 100% Stacked, Line with Markers, Stacked/100% with Markers, 3-D Line
- [ ] P0 Pie: Pie, 3-D Pie, Pie of Pie, Bar of Pie, Doughnut
- [ ] P0 Bar: Clustered, Stacked, 100% Stacked, 3-D variants
- [ ] P1 Area: Area, Stacked, 100% Stacked, 3-D variants
- [ ] P0 X Y (Scatter): Scatter, Smooth Lines and Markers, Smooth Lines, Straight Lines and Markers, Straight Lines, Bubble, 3-D Bubble
- [ ] P2 Map (Filled Map) `[365]`
- [ ] P2 Stock: High-Low-Close, Open-High-Low-Close, Volume-High-Low-Close, Volume-Open-High-Low-Close
- [ ] P2 Surface: 3-D Surface, Wireframe 3-D Surface, Contour, Wireframe Contour
- [ ] P1 Radar: Radar, Radar with Markers, Filled Radar
- [ ] P2 Treemap, Sunburst
- [ ] P2 Histogram, Pareto, Box & Whisker
- [ ] P2 Waterfall, Funnel
- [ ] P1 Combo: Clustered Column-Line, Clustered Column-Line on Secondary Axis, Stacked Area-Clustered Column, Custom Combination
- [ ] P1 Recommended Charts (from data heuristic)
- [ ] P1 Templates (saved chart templates)

### Chart contextual tabs
- [ ] P0 Chart Design: Add Chart Element (Axes, Axis Titles, Chart Title, Data Labels, Data Table, Error Bars, Gridlines, Legend, Lines, Trendline, Up/Down Bars), Quick Layout (Layout 1-12ish), Change Colors (Colorful palettes 1-4, Monochromatic 1-13), Chart Styles gallery (Style 1-14), Switch Row/Column, Select Data, Edit Data (embedded worksheet - in web: simple grid editor), Refresh Data, Change Chart Type, Save as Template, Move Chart
- [ ] P0 Chart Format: Current Selection dropdown (Chart Area, Plot Area, Series, Axes, Legend, Title...), Format Selection, Reset to Match Style, Insert Shapes, Shape Styles, WordArt Styles, Arrange, Size
- [ ] P0 Chart quick-buttons (right of chart): Chart Elements (+), Chart Styles (brush), Chart Filters (funnel: series/categories show/hide), 
- [ ] P0 Format pane for chart elements: Axis options (bounds min/max, major/minor units, scale (log), labels, number format, tick marks, label position, reverse order, crosses at, display units), Series options (gap width, overlap, series overlap, angle of first slice, doughnut hole size, explosion, secondary axis, smooth line, marker options, fill/line, trendline types: exponential, linear, logarithmic, moving average, polynomial, power; forecast), Data labels (value, category name, series name, percentage, legend key, separator, position: center/inside end/inside base/outside end/best fit/left/right/above/below, number format), Legend (Top/Bottom/Left/Right/Top Right, overlay), Title, Plot area, Chart area fill/border
- [ ] P1 Chart data embedded workbook (Excel-like grid with Edit Data in Excel `[D]`); data range handle; formulas minimal (P2)
- [ ] P1 Linked charts from Excel (paste link) `[D]`
- [ ] P2 Chart animations by series/category, chart text auto-resize

---

## 16. Slide Master view / layouts

### Slide Master tab
- [ ] P0 Edit Master: Insert Slide Master, Insert Layout, Delete, Rename, Preserve (pin icon), Master Layout (check placeholders: Title, Text, Date, Slide Number, Footer), Insert Placeholder (Content, Text, Picture, Chart, Table, SmartArt, Media, Online Image, Vertical text/ content...), Themes / Colors / Fonts / Effects / Background Styles / Hide Background Graphics, Slide Size, Close Master View
- [ ] P0 Master slide has placeholders: Title, Body (5 levels: Click to edit Master text styles; Second level; Third; Fourth; Fifth), Date, Footer, Slide Number; plus any shapes/images (logos) that appear on all layouts
- [ ] P0 Slide master is the top thumbnail; layouts are indented beneath; hovering shows names and "used by slides"
- [ ] P0 Text styles defined in master (titleStyle, bodyStyle (lvl1-9), otherStyle) and inherited by layouts and slides
- [ ] P1 Multiple masters per presentation (each with its own layouts and theme); delete unused; Preserve Master
- [ ] P1 Layout-specific: Title Only, footers, Hide Background Graphics per layout, Background per layout
- [ ] P1 Custom layout creation with custom placeholders (placeholder types: Content, Text, Picture, Chart, Table, SmartArt, Media, Online Image; Vertical variants)
- [ ] P1 Apply layout to slides; reset; "Keep source formatting" on paste across masters

### Standard 11 layouts in Office Theme (names + placeholders)
(widescreen 13.333 x 7.5 in, approx positions in EMU omitted; roughly: title at top 0.5in margin)
1. [ ] P0 **Title Slide** - Center Title (ctrTitle, ~60pt in Aptos theme; 60 Calibri Light 2013 theme), Subtitle (subTitle, 24pt), Date, Footer, Slide Number
2. [ ] P0 **Title and Content** - Title, Content (obj, 5 levels), Date, Footer, Slide Number
3. [ ] P0 **Section Header** - Title (60pt, bottom-anchored), Text (24pt, gray), Date, Footer, Slide Number
4. [ ] P0 **Two Content** - Title, Content Left (obj), Content Right (obj), Date, Footer, Slide Number
5. [ ] P0 **Comparison** - Title, Text Placeholder (left heading, bold 24pt), Content Left, Text Placeholder (right heading), Content Right, Date, Footer, Slide Number
6. [ ] P0 **Title Only** - Title, Date, Footer, Slide Number
7. [ ] P0 **Blank** - Date, Footer, Slide Number only
8. [ ] P1 **Content with Caption** - Title (32pt, left narrow), Content (right large), Text (caption left, 16pt), Date, Footer, Slide Number
9. [ ] P1 **Picture with Caption** - Title (32pt), Picture placeholder (pic), Text (caption, 16pt), Date, Footer, Slide Number
10. [ ] P2 **Title and Vertical Text** - Title, Vertical Text Placeholder (vert), Date, Footer, Slide Number
11. [ ] P2 **Vertical Title and Text** - Vertical Title (right), Vertical Text (left), Date, Footer, Slide Number

- [ ] P0 Placeholder types: title, ctrTitle, subTitle, body, obj (content), chart, tbl, clipArt, dgm (SmartArt), media, pic, dt, ftr, sldNum, sldImg (notes), hdr
- [ ] P0 Placeholder behaviors: empty placeholder shows prompt text and 6-icon content picker (Table, Chart, SmartArt Graphic, Pictures, Online Pictures, Video/Media Icons); prompt text not printed/shown; deleting content restores placeholder; autofit title/body (Shrink text on overflow by default for body; Normal Autofit with fontScale and lnSpcReduction), orphaned placeholders when layout changes
- [ ] P0 Default Office theme text sizes (2013-2022): Title 44pt (Calibri Light), body L1 28, L2 24, L3 20, L4 18, L5 18; Aptos theme: Title Aptos Display 44, body L1 28, L2 24, L3 20, L4 18, L5 18; footers 12pt gray (tx1 tint 75%)

### Handout/Notes master (see 10.2)
- [ ] P1 Notes Master: slide image (4:3 area scaled), notes body placeholder, header, date, footer, page number

---

## 17. Slide panes, thumbnails, and workspace behavior

### Thumbnail pane (left)
- [ ] P0 Click to select; Shift+click range; Ctrl+click multi; Ctrl+A all
- [ ] P0 Drag to reorder; Ctrl+drag duplicate (copy); drop indicator line
- [ ] P0 Enter in thumbnail pane = new slide after; Delete/Backspace = delete; Ctrl+Up/Down move slide up/down; Ctrl+Shift+Up/Down to start/end
- [ ] P0 Right-click context menu: Cut, Copy, Paste Options (Use Destination Theme, Keep Source Formatting, Picture), New Slide, Duplicate Slide, Delete Slide, Add Section, Layout, Reset, Format Background, Photo Album..., Hide Slide, New Comment, Add Zoom? 
- [ ] P0 Slide numbers shown left of thumbnails; hidden slide shows slashed number and dimmed thumbnail; star icon indicates animation/transition
- [ ] P0 Section headers in thumbnail pane (collapse/expand, rename, with slide count)
- [ ] P1 Drag section headers to reorder sections (moves slides); Collapse All / Expand All
- [ ] P1 Resizable pane, collapse pane (drag to edge / Ctrl+Shift+Tab to toggle Outline <-> Thumbnails)
- [ ] P1 Paste slides from other presentation with Keep Source Formatting / Use Destination Theme
- [ ] P1 Thumbnails regenerate live; lazy rendering for large decks

### Slide pane / canvas
- [ ] P0 Drop shadow canvas, gray workspace; zoom with fit; click empty area to deselect; click-drag marquee select; Esc deselect
- [ ] P0 Text editing: click into placeholder -> insertion point; double-click word select; triple-click paragraph; Shift+arrows; spell squiggles; auto-capitalize; autocorrect; smart quotes; autoformat bullets (typing "* " -> bullet, "1. " -> numbering)
- [ ] P0 Object selection: click selects shape (frame handles); Enter enters text edit; Esc exits to select shape; Tab cycles objects in z-order; Ctrl+Click inside group; click-click for object within group
- [ ] P0 Drag to move, Shift = constrain axis; Ctrl+drag = duplicate; Alt = ignore snap; arrow keys nudge
- [ ] P0 Rotation handle with angle tooltip; Shift snaps to 15 deg
- [ ] P0 Proportional resizing with Shift (corner); Ctrl center resize
- [ ] P1 Mini toolbar (floating on selection: font, size, bold/italic/underline, color, bullets, alignment, Styles/Fill/Outline for shapes)
- [ ] P1 Quick Analysis? (none), Paste Options floating button after paste (Ctrl)
- [ ] P1 AutoFit Options button (Autofit Text to Placeholder, Stop Fitting Text to This Placeholder, Split Text Between Two Slides, Continue on a New Slide, Change to Two Columns, Control AutoCorrect Options)
- [ ] P1 Layout Reset flag; Design Ideas pane auto-pop `[365]`
- [ ] P1 "Click to add notes" pane; resizable; rich text (bullets, bold)
- [ ] P1 Right-click context menus for: slide background (Grid and Guides, Ruler, Layout, Reset Slide, Format Background, New Comment, Paste options), text (Cut/Copy/Paste, Font, Paragraph, Bullets, Numbering, Hyperlink, Smart Lookup, Synonyms, Translate, New Comment, Format Shape, Text Effects), shape (Cut/Copy/Paste, Edit Text, Edit Points, Group, Bring to Front, Send to Back, Link, Save as Picture, Translate, Size and Position, Format Shape, Set as Default, Add Animation, Style, Fill, Outline, New Comment), picture (+ Crop, Change Picture, Save as Picture, Edit Alt Text, Compress, Reset), table, chart (Edit Data, Change Chart Type, Select Data, 3-D Rotation), video/audio (Trim, Play/Pause, Preview)

### Status bar (bottom)
- [ ] P0 Slide X of Y
- [ ] P1 Language (spell check language), Accessibility: Good to go / Investigate
- [ ] P0 Notes toggle button (shows/hides notes pane); Comments toggle
- [ ] P0 View buttons: Normal, Slide Sorter, Reading View, Slide Show
- [ ] P0 Zoom slider (-/+ with %), Fit slide to current window button
- [ ] P2 Theme name? (older versions), Spell-check status icon, Display settings, Recording status

---

## 18. Picture Format / Graphics Format / Media tabs (contextual)

### Picture Format
- [ ] P0 Adjust: Remove Background (Background Removal tab: Mark Areas to Keep/Remove, Discard All Changes, Keep Changes) `[D/W partial]`, Corrections (Sharpen/Soften -50% to +50%; Brightness/Contrast grid 5x5; Picture Corrections options), Color (Color Saturation 0/33/66/100/150/200/300/400%; Color Tone 4700K-11200K; Recolor: No Recolor, Grayscale, Sepia, Washout, Black and White 25/50/75/Threshold, Dark/Light variations of each accent; Set Transparent Color; Picture Color Options), Artistic Effects (Marker, Pencil Grayscale, Pencil Sketch, Line Drawing, Chalk Sketch, Painting Strokes, Paint Brush, Glow Diffused, Blur, Light Screen, Watercolor Sponge, Film Grain, Mosaic Bubbles, Glass, Cement, Texturizer, Crisscross Etching, Pastels Smooth, Plastic Wrap, Photocopy, Glow Edges, Cutout), Transparency (presets 0-95%), Compress Pictures (Apply only to this picture, Delete cropped areas, Resolution: 330/220/150/96 ppi/ Use document resolution), Change Picture (From a File, Stock Images, Online, From Icons), Reset Picture (and Size)
- [ ] P0 Picture Styles gallery (28 presets: Simple Frame White/Black, Beveled Matte White, Metal Frame, Rounded Diagonal Corner White, Soft Edge Rectangle, Reflected Rounded Rectangle, Compound Frame Black, Drop Shadow Rectangle, Rotated White, Snip Diagonal Corner White, Moderate Frame White, Center Shadow Rectangle, Double Frame Black/Gray, Beveled Oval Black, Rounded Rectangle, Metal Rounded Rectangle, Metal Oval, Perspective Shadow White, Relaxed Perspective White, Soft Edge Oval, Bevel Perspective, Bevel Perspective Left/Right, Reflected Perspective Right, ... ) + Picture Border (color, weight, dashes) + Picture Effects (Preset, Shadow, Reflection, Glow, Soft Edges, Bevel, 3-D Rotation) + Picture Layout (convert to SmartArt picture layouts)
- [ ] P1 Accessibility: Alt Text
- [ ] P0 Arrange: Bring Forward, Send Backward, Selection Pane, Align, Group, Rotate
- [ ] P0 Size: Crop (Crop, Crop to Shape (all preset shapes), Aspect Ratio (Square 1:1; Portrait 2:3, 3:4, 3:5, 4:5; Landscape 3:2, 4:3, 5:3, 5:4, 16:9, 16:10), Fill, Fit), Height, Width, lock aspect; crop handles (black L-shaped), pan image inside crop frame, crop to exact via Format Picture > Crop (Picture position X/Y, Crop position, Width/Height offset)
- [ ] P1 Format Picture pane: Fill & Line, Effects, Size & Properties, Picture (Corrections, Color, Crop)
- [ ] P1 Picture placeholders auto-crop to fill

### Graphics Format (SVG/icons)
- [ ] P1 Graphics Fill, Graphics Outline, Graphics Effects, Graphics Styles, Change Graphic, Convert to Shape, Alt text, Reset

### 3D Model tab
- [ ] P2 3D Model Views, Reset 3D Model, Pan & Zoom, Rotate handle, Animations (Arrive, Turntable, Swing, Jump & Turn)

### Video Format / Playback; Audio Format / Playback
- [ ] P0 Video Format: Corrections, Color, Poster Frame (Current Frame / Image from File / Reset), Video Styles, Video Shape, Video Border, Video Effects, Arrange, Size, Crop, Alt Text
- [ ] P0 Playback: Preview/Play, Add/Remove Bookmark, Trim Video (start/end time sliders; frame step), Fade Duration (Fade In, Fade Out), Volume (Low/Medium/High/Mute), Start (On Click/Automatically/in Click Sequence), Play Full Screen, Hide While Not Playing, Loop until Stopped, Rewind after Playing, Add captions (Insert Captions .vtt)
- [ ] P1 Audio: Play Across Slides, Hide During Show, Loop, Rewind, Volume, Fade, Trim, Audio Styles (No Style / Play in Background), Add Captions
- [ ] P1 Video Format "Video Border", "Compress Media", "Media Compatibility"
- [ ] P1 Cameo / Screen Recording object format

---

## 19. Text and drawing object model (cross-cutting requirements)

- [ ] P0 Rich text runs: font, size, color, bold, italic, underline, strike, super/subscript, highlight, hyperlink per run
- [ ] P0 Paragraph props: level, alignment, bullet type, indents, spacing, line spacing
- [ ] P0 Text frames: inset, wrap, autofit (none/shape/normal), anchor, vertical text, columns, rotation of text in shape
- [ ] P0 Inline fields: slide number, date/time, (datetime formats 1-13+)
- [ ] P1 Language tagging per run; East Asian / complex script fonts (RTL/Arabic/Hebrew; bidi), East Asian line breaking; Hangul/Kanji; vertical text
- [ ] P1 Lists: bullet fonts (Arial, Wingdings, Symbol), picture bullets, autonumber schemes (arabicPeriod, arabicParenR, romanUcPeriod, alphaLcParenR, alphaUcPeriod, romanLcPeriod, alphaLcPeriod...)
- [ ] P1 Text effects on runs: shadow, outline, glow, reflection, gradient fill, 3D (via WordArt)
- [ ] P1 Equations (OMML) rendering (MathML/KaTeX)
- [ ] P1 Hyperlinks, mailto, action settings on any shape/text
- [ ] P1 Color model: scheme colors (bg1/tx1/bg2/tx2/accent1-6/hlink/folHlink) with lumMod/lumOff/tint/shade/alpha; srgbClr, sysClr, prstClr; theme color variants (Lighter 80/60/40%, Darker 25/50%)
- [ ] P1 Fill types: solid, gradient (linear, radial path/circle, rectangle, shape; 2-10 stops), blip (picture; stretch/tile), pattern (48 presets: 5%,10%,...90%, Light/Dark/Wide Upward Diagonal, Horizontal/Vertical, Cross, Diagonal Cross, Trellis, Weave, Divot, Dotted Grid, Zig Zag, Shingle, Sphere, Plaid, Brick, Wave, Confetti etc.), group fill, no fill
- [ ] P1 Effects: outerShdw, innerShdw, prstShdw, glow, softEdge, reflection, blur, fillOverlay, 3-D scene (camera, light rig) + sp3d (bevel, extrusion, contour, material)
- [ ] P1 Line props: width, compound, dash (solid, sysDot, sysDash, dash, dashDot, lgDash, lgDashDot, lgDashDotDot), cap, join, head/tail end
- [ ] P1 Cropping, picture recolor (duotone, grayscale), alpha, brightness/contrast (lum), blur, artistic effects (ext)
- [ ] P1 Alt-text/descr, name, title, hidden flag, lock flags (noGrp, noSelect, noRot, noChangeAspect, noMove, noResize, noTextEdit)
- [ ] P1 Z-order, groups with child transforms (chOff/chExt), flips, rotation
- [ ] P2 Custom geometry (custGeom) with path commands: moveTo, lnTo, arcTo, cubicBezTo, quadBezTo, close; formulas/adjustments
- [ ] P2 Bookmarks/sections list, custom XML, tags, document properties

---

## 20. Default theme data

### 20.1 Office Theme (2023+, "Office Theme" with Aptos)
Color scheme "Office" (2023): 
| Slot | Hex |
|---|---|
| Dark 1 (Text 1 / tx1) | 000000 (windowText) |
| Light 1 (Background 1 / bg1) | FFFFFF (window) |
| Dark 2 (Text 2 / tx2) | 0E2841 |
| Light 2 (Background 2 / bg2) | E8E8E8 |
| Accent 1 | 156082 |
| Accent 2 | E97132 |
| Accent 3 | 196B24 |
| Accent 4 | 0F9ED5 |
| Accent 5 | A02B93 |
| Accent 6 | 4EA72E |
| Hyperlink | 467886 |
| Followed Hyperlink | 96607D |

- [ ] P0 Fonts: Headings = **Aptos Display**; Body = **Aptos** (Latin). East Asian/complex script fallbacks by script (e.g., Yu Gothic, Malgun Gothic, SimSun/Microsoft YaHei etc.). Web clone fallback stack: "Aptos", "Segoe UI", system-ui, sans-serif
- [ ] P0 Format scheme: default shape = Accent1 fill, shade line (≈1pt in 2013, 0.75pt in 2023), no shadow; text on shape = lt1 (white) centered
- [ ] P0 Slide master text: Title 44pt, anchored middle/ctr-left, tx1; body L1 28pt bullets "•" Arial; L2 24; L3 20; L4 18; L5 18; spacing: line 90%, before 10pt (L1) / 5pt (L2+); bullet indents 0.25in steps (marL 228600 / indent -228600 for L1 etc.)
- [ ] P0 Title slide title 60pt centered; subtitle 24pt centered
- [ ] P0 Footer placeholders: date (left), footer (center), slide number (right), 12pt tx1 tint 82% (gray)
- [ ] P1 Variants: 4 variants (white bg, light-gray, dark navy, black?) (approximate: Variant 1 = white; 2 = bg2? ; 3 = dark2; 4 = black)

### 20.2 Legacy Office Theme 2013-2022 (Calibri)
| Slot | Hex |
|---|---|
| Dark 1 | 000000 |
| Light 1 | FFFFFF |
| Dark 2 | 44546A |
| Light 2 | E7E6E6 |
| Accent 1 | 4472C4 |
| Accent 2 | ED7D31 |
| Accent 3 | A5A5A5 |
| Accent 4 | FFC000 |
| Accent 5 | 5B9BD5 |
| Accent 6 | 70AD47 |
| Hyperlink | 0563C1 |
| Followed Hyperlink | 954F72 |

- [ ] P1 Fonts: Headings = Calibri Light; Body = Calibri
- [ ] P2 Office 2013 original (first release) Accent1 = 5B9BD5, Accent 5 = 4472C4 (order swapped in 2016+)
- [ ] P2 Office 2007-2010 theme: dk2 1F497D, lt2 EEECE1, accents 4F81BD, C0504D, 9BBB59, 8064A2, 4BACC6, F79646; hlink 0000FF, folHlink 800080; fonts Cambria (headings) / Calibri (body)

### 20.3 Color picker palettes
- [ ] P0 Theme Colors grid: row 1 = 10 base colors (bg1, tx1, bg2, tx2, accent1..6 -> order white, black, lt2, dk2, accents), rows 2-6 = lighter 80%, 60%, 40% and darker 25%, 50% (for white: darker 5/15/25/35/50)
- [ ] P0 Standard Colors (10): Dark Red C00000, Red FF0000, Orange FFC000, Yellow FFFF00, Light Green 92D050, Green 00B050, Light Blue 00B0F0, Blue 0070C0, Dark Blue 002060, Purple 7030A0
- [ ] P0 Recent Colors row, More Colors dialog (Standard hex palette of 127 hexagons; Custom: RGB sliders/ HSL, Hex field, Transparency slider), Eyedropper

### 20.4 Slide sizes (Design > Slide Size > Custom)
| Name | Width x Height (in) | EMU (cx x cy) |
|---|---|---|
| Widescreen (16:9) default | 13.333 x 7.5 | 12192000 x 6858000 |
| Standard (4:3) | 10 x 7.5 | 9144000 x 6858000 |
| On-screen Show (16:9) | 10 x 5.625 | 9144000 x 5143500 |
| On-screen Show (16:10) | 10 x 6.25 | 9144000 x 5715000 |
| On-screen Show (4:3) | 10 x 7.5 | 9144000 x 6858000 |
| Letter Paper (8.5x11 in) | 10 x 7.5 | 9144000 x 6858000 |
| Ledger Paper (11x17 in) | 13.319 x 9.99 | 12179300 x 9134475 |
| A3 Paper (297x420 mm) | 14 x 10.5 | 12801600 x 9601200 |
| A4 Paper (210x297 mm) | 10.83 x 7.5 | 9906000 x 6858000 |
| B4 (ISO) Paper (250x353 mm) | 11.84 x 8.88 | 10826750 x 8120063 |
| B5 (ISO) Paper (176x250 mm) | 7.84 x 5.88 | 7169150 x 5376863 |
| 35mm Slides | 11.25 x 7.5 | 10287000 x 6858000 |
| Overhead | 10 x 7.5 | 9144000 x 6858000 |
| Banner | 8 x 1 | 7315200 x 914400 |
| Custom | min 1 in, max 56 in each | |

- [ ] P0 Support custom sizes, portrait/landscape, scale content on resize (Maximize / Ensure Fit)
- [ ] P1 Notes page size default 6.858 x 9.144 in (portrait 3:4)

---

## 21. Fonts, bullets, number formats (lists)

### 21.1 Fonts
- [ ] P0 Theme fonts: +Headings (+mj-lt), +Body (+mn-lt); East Asian (+mj-ea/+mn-ea); Complex (+mj-cs/+mn-cs)
- [ ] P0 Core web-safe stack to offer: Aptos (if available), Calibri, Calibri Light, Arial, Arial Black, Arial Narrow, Segoe UI, Cambria, Candara, Consolas, Constantia, Corbel, Courier New, Franklin Gothic, Garamond, Georgia, Gill Sans MT, Helvetica, Impact, Lucida Console/Sans, Palatino Linotype, Rockwell, Tahoma, Times New Roman, Trebuchet MS, Verdana, Wingdings, Wingdings 2/3, Webdings, Symbol, Bookman Old Style, Book Antiqua, Century Gothic, Century Schoolbook, Comic Sans MS, MS Gothic/Mincho, Tw Cen MT, Cooper Black, Copperplate Gothic, Bahnschrift, Sitka (Heading, Text, ...), Leelawadee, Nirmala UI, Yu Gothic, Malgun Gothic, Microsoft YaHei, SimSun, Mongolian Baiti, Gadugi, Ebrima, Javanese Text, Myanmar Text, Segoe Script/Print/UI Symbol/Emoji, Source Sans Pro (in cloud fonts)
- [ ] P1 Open-source metric-compatible substitutes for web: Carlito (Calibri), Caladea (Cambria), Liberation Sans/Serif/Mono (Arial/TNR/Courier New), plus Google Fonts catalog; font embedding (.pptx embedded TTF obfuscated `.fntdata`); missing font substitution UI (Replace Fonts)
- [ ] P1 Cloud fonts (Microsoft 365 downloadable fonts) -> model as hosted font library
- [ ] P2 Theme font preview in list, favorites/recent, font fallback indicators

### 21.2 Bullets
- [ ] P0 Built-in: • (filled round, Arial U+2022), o (hollow round, Courier New), ▪ (filled square, Wingdings §), ❖ (star diamond, Wingdings v), ➢ (arrow, Wingdings Ø), ✓ (check, Wingdings ü), plus Hollow Square (q), Star (Wingdings ✱ / 'ü'?), Arrow; Picture bullets; Symbol bullets (any font glyph); Auto bullet size (25%-400%), color follow-text or custom
- [ ] P0 Autoformat shortcuts: "* " → •, "- " → –, "> " → arrow, "1." → numbered, "a." → alpha

### 21.3 Numbering (buAutoNum types)
- [ ] P0 arabicPeriod (1.), arabicParenR (1)), arabicParenBoth ((1)), romanUcPeriod (I.), romanLcPeriod (i.), alphaUcPeriod (A.), alphaLcPeriod (a.), alphaUcParenR (A)), alphaLcParenR (a)), alphaLcParenBoth, romanUcParenBoth..., arabicPlain, circleNumDbPlain, ea1JpnChsDbPeriod/etc. (East Asian), hebrew, arabic etc.; Start At N

### 21.4 Date/time formats (Header & Footer / Insert)
- [ ] P1 e.g., 12/9/2026; Wednesday, December 9, 2026; 9 December 2026; December 9, 2026; 9-Dec-26; December 26; Dec-26; 12/9/2026 4:12 PM; 12/9/2026 4:12:30 PM; 16:12; 16:12:30; 4:12 PM; 4:12:30 PM (13 total, locale-dependent)

---

## 22. Keyboard shortcuts (from Microsoft Support; Windows unless noted, Mac in parentheses)

### Frequently used
- [ ] P0 New presentation Ctrl+N (Cmd+N); New slide Ctrl+M (Cmd+Shift+N); Bold Ctrl+B; Italic Ctrl+I; Underline Ctrl+U; Font dialog Ctrl+T (Cmd+T)
- [ ] P0 Cut Ctrl+X; Copy Ctrl+C; Paste Ctrl+V; Undo Ctrl+Z; Redo Ctrl+Y (Cmd+Y / Cmd+Shift+Z); Hyperlink Ctrl+K; New comment Ctrl+Alt+M (Cmd+Shift+M)
- [ ] P0 Next slide Page Down; Previous slide Page Up; Start slide show F5 (Cmd+Shift+Return); End show Esc; Print Ctrl+P; Save Ctrl+S; Close PowerPoint Ctrl+Q (Cmd+Q)

### Presentations and slides
- [ ] P0 Zoom out Ctrl+Minus; Zoom in Ctrl+Plus; Zoom to fit Ctrl+Alt+O; Duplicate slide Ctrl+Shift+D; Open Ctrl+O; Close presentation Ctrl+D? (Ctrl+W); Save As Ctrl+Shift+S; Esc cancel
- [ ] P2 (Mac) New from template Cmd+Shift+P; Format background Cmd+Shift+2; Open recent Cmd+Shift+O; Cycle windows Cmd+~

### Copy objects and text
- [ ] P0 Copy formatting Ctrl+Shift+C; Paste formatting Ctrl+Shift+V; Duplicate objects Ctrl+D (or Ctrl+drag); Paste Special Ctrl+Alt+V
- [ ] P1 Copy animation Alt+Shift+C; Paste animation Alt+Shift+V

### Work in objects
- [ ] P0 Select next/prev object Tab / Shift+Tab; Select all objects Ctrl+A; Group Ctrl+G; Ungroup Ctrl+Shift+G; Regroup Ctrl+Shift+J
- [ ] P0 Send back one Ctrl+Shift+[ ; Bring forward one Ctrl+Shift+] ; (web: Ctrl+[ / Ctrl+]; to back/front Ctrl+Shift+[ / ])
- [ ] P0 Rotate 15° clockwise Alt+Right; counter Alt+Left; Move: arrow keys; Resize: Shift+arrow
- [ ] P1 Focus first floating shape Ctrl+Alt+5; Select text within selected object Enter; Select object when editing text Esc; Play/pause media Ctrl+Space; Insert equation Alt+=; Context menu Shift+F10 / Menu key; Edit linked object Shift+F10, O, Enter, E

### Select / delete / move in text
- [ ] P0 Shift+Left/Right (char), Ctrl+Shift+Left/Right (word), Shift+Up/Down (line), Ctrl+Shift+Up/Down (paragraph), Shift+Home/End (to line start/end), Ctrl+Shift+Home/End (to text box start/end)
- [ ] P0 Backspace, Ctrl+Backspace (prev word), Delete, Ctrl+Delete (next word)
- [ ] P0 Ctrl+Left/Right word; Home/End line; Ctrl+Up/Down paragraph; Ctrl+Home/End text box; Ctrl+Enter next placeholder (adds slide at last)
- [ ] P0 Alt+Shift+Left/Right promote/demote; Alt+Shift+Up/Down move paragraph up/down; Tab/Shift+Tab indent in list

### Find/Replace
- [ ] P0 Find Ctrl+F; Replace Ctrl+H; Repeat find Shift+F4

### Format text
- [ ] P0 Ctrl+Shift+F font dialog; Ctrl+Shift+> / Ctrl+Shift+< increase/decrease font size (also Ctrl+] / Ctrl+[ — one-step); Shift+F3 change case; Ctrl+= subscript; Ctrl+Shift++ superscript; Ctrl+Space clear formatting
- [ ] P0 Alignment Ctrl+E center, Ctrl+J justify, Ctrl+L left, Ctrl+R right
- [ ] P1 Autoformat: `*` bullet, `-` hyphens, `>` arrow, `<>` diamond, `->` arrow, `=>` double arrow (type then Space)

### Tables
- [ ] P0 Tab next cell (new row at end); Shift+Tab prev; Up/Down move between rows; Ctrl+Tab tab char; Enter new paragraph in cell

### Move slides
- [ ] P0 Ctrl+Up/Down move slide up/down; Ctrl+Shift+Up/Down to beginning/end

### Views and panes
- [ ] P0 Presenter view Alt+F5; Slide show F5; Slide show from current Shift+F5; Toggle outline/thumbnails Ctrl+Shift+Tab; Ribbon collapse Ctrl+F1
- [ ] P1 Show/hide guides Alt+F9; grid Shift+F9; cycle panes F6 / Shift+F6; Outline level 1 headings Alt+Shift+1; Expand/collapse outline Alt+Shift++/-; Help F1; Selection pane Alt+F10; Spelling F7; Thesaurus Shift+F7
- [ ] P1 Mac views: Normal Cmd+1; Slide Sorter Cmd+2; Notes Page Cmd+3; Outline Cmd+4; Slide Master Cmd+Option+1; Handout Master Cmd+Option+2; Notes Master Cmd+Option+3; Full screen Cmd+Ctrl+F

### Selection pane (Alt+F10)
- [ ] P1 Cycle F6; Up/Down move focus; Left/Right collapse/expand group; Enter/Space select; F2 rename; Ctrl+Shift+F / Ctrl+Shift+B bring forward/send backward; Ctrl+Shift+S show/hide item; Alt+Shift+1 collapse all; Alt+Shift+9 expand all

### Ribbon access keys (Windows)
- [ ] P2 Alt+Q search; Alt+F File; Alt+H Home; Alt+N Insert; Alt+J,I Draw; Alt+G Design; Alt+K Transitions; Alt+A Animations; Alt+S Slide Show; Alt+R Review; Alt+W View; Alt+E Recording; Alt+Y,2 Help; common: Alt+H,L layout; Alt+H,F,S font size; Alt+N,X text box; Alt+N,P,D picture; Alt+N,S,H shape; Alt+G,H theme; Alt+W,Q zoom; Alt+W,P,N notes pane; Alt+P,P print all; Ctrl+Shift+F10 tooltip; Ctrl+F6 move between regions `[W]`

### Slide show playback shortcuts
- [ ] P0 Next: N, Enter, Space, Right, Down, Page Down, mouse click; Previous: P, Backspace, Left, Up, Page Up
- [ ] P0 Go to slide #: type number + Enter; Home first; End last; Esc/Hyphen end show
- [ ] P0 B or . black screen; W or , white screen; (press again to resume)
- [ ] P1 S or + pause/resume auto-advance; E erase ink; H next hidden slide; Ctrl+P pen; Ctrl+A arrow; Ctrl+E eraser; Ctrl+I highlighter; Ctrl+L laser pointer; Ctrl+M show/hide ink; Ctrl+H hide pointer and nav buttons; Ctrl+U auto-hide pointer; Ctrl+T show taskbar; Ctrl+S All Slides dialog; F1 help; Tab next hyperlink/action; Shift+Tab previous; Enter on link; Ctrl+Plus / Ctrl+Minus zoom (Win+Plus/Minus magnifier); Alt+Tab switch apps; 1-9 + Enter go to slide; Left+Right mouse buttons held for 2 s = back to first slide; Alt+N/Alt+P? ; Ctrl+Shift+F10? ; J = captions (web)

### Web-specific additions `[W]`
- [ ] P1 Alt+Period (Win)/Ctrl+Period (Mac) show access keys; Ctrl+F6 cycle regions; Enter/F2 edit placeholder; Ctrl+Click/Shift+Click multi-select; Ctrl+Enter post comment

---

## 23. Misc cross-cutting features

### Notes
- [ ] P0 Speaker notes per slide (rich text), Notes pane toggle, Notes page view, print notes
- [ ] P1 Notes in Presenter View with adjustable font size

### Sections
- [ ] P1 Add/Rename/Remove/Collapse/Expand/Move; Slide Zoom/Section Zoom use sections; print by section; sections in Sorter and Thumbnail panes

### Hide Slide / Duplicate / Delete / Skip
- [ ] P0 Hide Slide toggle (slide.show="0"), Duplicate Slide, Delete Slide, Copy/Paste slide, Reuse Slides

### Search and navigation
- [ ] P1 Search box ("Tell me") for commands + help + Smart Lookup + Find in presentation
- [ ] P1 Go to slide dialog (Ctrl+G? none; via Slide Show)

### Collaboration `[365]`
- [ ] P1 Co-authoring, presence, change notifications, version history, Comments & @mentions, Share link permissions, Check who is editing, Real-time sync conflict resolution
- [ ] P2 Teams integration, SharePoint sync, "Catch up" (changes since last open)

### Copilot / AI `[365]`
- [ ] P2 Create presentation from prompt/file, Add slide, Rewrite/summarize/ask questions, Reorganize, Add images, Speaker notes generation, Designer, Alt text auto-generation

### Designer / Design Ideas `[365]`
- [ ] P2 Layout suggestions for pictures/text/charts; Presentation Designer pane with thumbnails; "Allow PowerPoint to automatically show me design ideas"; Quick Starter, PowerPoint Designer for icons/timeline from list

### Morph / Zoom / Cameo advanced
- [ ] P1 Morph transitions (match by object name `!!`, text words/chars, shape interpolation of position/size/rotation/color)
- [ ] P2 Slide Zoom/Section Zoom/Summary Zoom
- [ ] P2 Live Camera Cameo with shape/style

### Import/Export
- [ ] P0 PPTX roundtrip fidelity (theme, master, layouts, placeholders, shapes, text, tables, charts, images, notes, transitions, animation timing tree (p:timing), comments)
- [ ] P1 Google Slides/ODP import (via conversion), PDF import as images (P2)
- [ ] P1 Export slides as images; "Save as Picture" for shape selection (PNG, JPG, GIF, TIFF, BMP, SVG, EMF, WMF)
- [ ] P1 HTML presentation export / shareable viewer link (clone-specific)

### Protections/limits
- [ ] P2 Password protection, read-only, Mark as final, Digital signatures, IRM
- [ ] P2 Max sizes: slide dims up to 56 in; 4000 pt font; 2147483647 slides? (practical 10k)

### Internationalization / RTL
- [ ] P1 RTL slide layout/language (Arabic, Hebrew), vertical text East Asian, UI localization

### Accessibility
- [ ] P1 Keyboard navigation of ribbon/panes, screen reader labels (ARIA), high contrast, reading order, alt text, captions, color-contrast check, "Check Accessibility" command

### Performance targets for clone (non-feature notes)
- [ ] P0 Smooth editing at 100+ slides, 500 objects/slide; thumbnail virtualization; text layout engine matching PowerPoint line-breaking within ~1 line tolerance; font metrics via Canvas/OpenType parsing

---

## 24. Suggested MVP slicing (derived from priorities)

1. **MVP (P0)**: Normal view (thumbnails + canvas + notes), slide CRUD/reorder/duplicate/hide, layouts/master/theme (Aptos Office theme + 2013 theme), text boxes/placeholders with rich text + bullets/numbering, shapes (basic set + lines/arrows/connectors), pictures (insert/crop/resize), tables (basic), charts (column/bar/line/pie/scatter), Format painter, align/distribute/group/order/rotate/flip, fill/outline/shadow, color picker with theme colors, clipboard, undo/redo, Find/Replace, spell check (browser), basic transitions (Fade, Push, Wipe, Morph-lite), basic animations (Appear/Fade/Fly In/Wipe/Zoom + exit + motion path lines, On Click/With/After, duration/delay), slide show with presenter view and notes, comments, Slide Sorter, PPTX/PDF import-export, Print to PDF, sections, zoom/fit, rulers/grid/guides/smart guides, keyboard shortcuts for P0 set.
2. **v1.x (P1)**: Outline view, handout/notes masters, SmartArt (core layouts), more chart types, WordArt, equation editor, video/audio, ink, background removal, artistic effects, slide zoom, record/rehearse, co-authoring, accessibility checker, custom shows, headers/footers, hyperlinks/actions, Edit Points, Merge Shapes, table styles gallery.
3. **P2**: 3D models, full transition set with 3D effects, Designer/Copilot, macros/add-ins, digital signatures, Photo Album, advanced chart types (treemap, waterfall, etc.), kiosk mode, video export.
