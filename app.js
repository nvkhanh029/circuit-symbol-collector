// Circuit Symbol Collector - pieces 1 to 6: start screen, canvas that records strokes,
// random page style, rendered picture, palm rejection (tablet + pen),
// saving on the device (IndexedDB) and resume, example pictures with show/hide, short guide,
// progress messages to the Google Sheet (piece 5), round 2 switch from the Sheet (piece 6),
// scene mode for the input-mode test set (piece 7), TEST code for a short scene practice run.

"use strict";

// ---------------------------------------------------------------- settings

const PERSON_CODES = ["P1", "P2", "P3", "P4", "P5", "P6", "P7"];
const DEVICE_PAIRS = ["tablet_pen", "tablet_finger", "laptop_finger", "phone_finger", "laptop_mouse"];
const SYMBOLS = [
  "cell", "battery", "lamp", "switch_open", "switch_closed", "resistor",
  "resistor_variable", "ammeter", "voltmeter", "capacitor", "diode",
];
const DRAWINGS_PER_SYMBOL = 15;          // per round (docs/collection-page-requirements.md, section 5)
const TOTAL = SYMBOLS.length * DRAWINGS_PER_SYMBOL;   // 165

// Page styles (requirements, section 5). The CSS classes are "page-" + name (see style.css).
const PAGE_STYLES = ["blank", "lined", "dotted"];

// Example pictures (requirements, section 5): one PNG per label, hand-drawn by the team lead.
const EXAMPLE_DIR = "examples/";

// Pen look. The same values are used on the screen and in the saved picture.
const INK_WIDTH = 3;
const INK_COLOR = "#111827";

// Device check (requirements, section 7): which device pairs fit each stroke device.
// "unknown" is not listed on purpose: it never triggers a message.
const DEVICE_FITS = {
  mouse: ["laptop_mouse"],
  stylus: ["tablet_pen"],
  finger: ["tablet_finger", "laptop_finger", "phone_finger"],
};

// false = a mismatch only shows a warning that the person can close.
// true  = before the first drawing is saved, a mismatch stops drawing and the person must reload.
// Keep it false until all 5 device pairs are tested on real devices (a device may report its input wrongly).
const DEVICE_CHECK_BLOCKS = false;

// Palm rejection (tablet + pen only): after the first pen stroke, finger touches are ignored.
// If this many ignored touches come in a row (no pen stroke between them), the person sees a message,
// because they may think drawing with a finger is fine. Value to be tuned on the real tablet.
const IGNORED_TOUCH_LIMIT = 2;

// The button of the device message ignores taps for this long after the message appears.
const MODAL_BUTTON_DELAY_MS = 500;

// Progress to the Google Sheet (requirements, section 10): the address of the Apps Script web app
// (it ends with /exec). Empty = progress is not sent. This address is not a secret: the browser must
// know it, so anyone can read it here. The script accepts only valid codes and numbers.
const PROGRESS_URL = "https://script.google.com/macros/s/AKfycbyLk1tn77mYVjufgITnQcaPbB_qm354bvj_BfzsVMZkgylDnrgLJKGnMgnGbiAI4GAR/exec";

// A message that could not be sent waits on the device and is sent again later.
// At most this many wait; when there are more, the oldest are dropped (progress only, never drawings).
const PROGRESS_QUEUE_MAX = 400;
const PROGRESS_TIMEOUT_MS = 15000;

// Round 2 switch (requirements, section 3): the page asks the same web app (GET) whether the team lead
// has typed "open" in the Sheet. The last answer is remembered on the device and used when the
// web app cannot be reached. Without PROGRESS_URL, round 2 stays closed.
const ROUND2_KEY = "round2Open";
const ROUND2_TIMEOUT_MS = 15000;

// ---------------------------------------------------------------- scene mode settings

// Scene mode (requirements, section 8): the input-mode test set. P7 does not draw it.
// TEST: a short practice run of scene mode, to try the page or show it to a new person.
// It has 1 canvas per case (8 canvases, one random symbol, text or doodle each), it is never saved
// on the device, it sends no progress message, and every Start begins a new run.
// Download still works (file name TEST_scene_...), so the scene file can be checked. Not real data.
const SCENE_TEST_CODE = "TEST";
// Redo run: a person redraws a fixed list of canvases of their scene session (P6, 7 Dec: case 8 drawn
// with the old texts, and 11 canvases without the hold). Like TEST: never saved on the device, no
// progress message, every Start begins again, and Download works (file <person>_scene_redo_<date>.json).
// Each canvas has the case, symbols and prompt of the old canvas; it is saved with id <person>_redo_001...
// and redo_of = the id of the old canvas it replaces.
const SCENE_REDO = {
  P6_REDO: {
    person: "P6",
    items: [
      redoItem("P6_scene_031", 3, ["capacitor"], null),
      redoItem("P6_scene_046", 5, [], "house"),
      redoItem("P6_scene_047", 5, [], "heart"),
      redoItem("P6_scene_048", 5, [], "zigzag"),
      redoItem("P6_scene_049", 5, [], "spiral"),
      redoItem("P6_scene_050", 5, [], "tree"),
      redoItem("P6_scene_051", 5, [], "cloud"),
      redoItem("P6_scene_052", 5, [], "fish"),
      redoItem("P6_scene_063", 6, ["battery"], null),
      redoItem("P6_scene_072", 7, ["cell", "capacitor"], null),
      redoItem("P6_scene_075", 7, ["switch_closed", "battery"], null),
      redoItem("P6_scene_078", 8, ["lamp"], null),
      redoItem("P6_scene_079", 8, ["ammeter"], null),
      redoItem("P6_scene_080", 8, ["switch_open"], null),
      redoItem("P6_scene_081", 8, ["voltmeter"], null),
      redoItem("P6_scene_082", 8, ["cell"], null),
      redoItem("P6_scene_083", 8, ["resistor"], null),
      redoItem("P6_scene_084", 8, ["resistor_variable"], null),
      redoItem("P6_scene_085", 8, ["capacitor"], null),
      redoItem("P6_scene_086", 8, ["battery"], null),
      redoItem("P6_scene_087", 8, ["diode"], null),
      redoItem("P6_scene_088", 8, ["switch_closed"], null),
    ],
  },
};
const SCENE_CODES = ["P1", "P2", "P3", "P4", "P5", "P6", "O1", "O2", SCENE_TEST_CODE].concat(Object.keys(SCENE_REDO));
const SCENE_CASE_COUNT = 8;
const SCENE_TOTAL = SCENE_CASE_COUNT * SYMBOLS.length;   // 88 canvases per person
const SCENE_TEST_TOTAL = SCENE_CASE_COUNT;               // 8 canvases in a TEST run

// Case 1: the long pause. It must be longer than the longest natural pause inside one drawing
// in rounds 1 and 2 (12.9 s; one 35.6 s pause is counted as an interruption).
const SCENE_LONG_PAUSE_MS = 20000;

// Texts of case 2 (written next to the symbol) and case 4 (handwriting, then hold), 11 each.
// Each canvas gets one, in random order. They are saved as "prompt".
const SCENE_TEXTS_CASE2 = ["R1", "R2", "C1", "D1", "K1", "L1", "E1", "A1", "V1", "5V", "2A"];
const SCENE_TEXTS_CASE4 = ["Ohm", "12 V", "I = 2A", "U = IR", "test", "note", "Bài 3", "mạch", "điện trở", "dòng điện", "ok"];
// Doodles of case 5 (not circuit symbols). Some are round or boxy on purpose (hard cases).
// The English name is saved as "prompt"; the screen shows the name in the page language.
const SCENE_DOODLES = ["star", "heart", "cloud", "smiley_face", "spiral", "house", "flower", "sun", "tree", "fish", "zigzag"];

// The steps of each case. kind: "ink" (the person draws), "timer" (wait, drawing blocked),
// "lasso" (the person chooses the lasso and draws a loop). group: the symbol group of the strokes
// drawn in this step (1 or 2), or null for ink that is not a symbol (text, wire, doodle).
// The step texts are in TEXT[lang].scene_steps, in the same order.
const SCENE_CASES = {
  1: [{ kind: "ink", group: 1 }, { kind: "timer" }, { kind: "ink", group: 1 }],
  2: [{ kind: "ink", group: null }, { kind: "ink", group: 1 }],
  3: [{ kind: "ink", group: null }, { kind: "ink", group: 1 }],
  4: [{ kind: "ink", group: null }],
  5: [{ kind: "ink", group: null }],
  6: [{ kind: "ink", group: 1 }],
  7: [{ kind: "ink", group: 1 }, { kind: "ink", group: 2 }],
  8: [{ kind: "ink", group: null }, { kind: "ink", group: 1 }, { kind: "lasso" }],
};

// Look of the lasso loop on screen (never saved as a stroke).
const LASSO_COLOR = "#7e3f98";

// ---------------------------------------------------------------- texts (Vietnamese is the default)

const TEXT = {
  vi: {
    title: "Thu thập ký hiệu mạch điện",
    person_code: "Mã của bạn",
    device_pair: "Thiết bị bạn đang dùng",
    round: "Vòng",
    round2_locked: "Vòng 2 chưa mở.",
    choose: "— chọn —",
    start: "Bắt đầu",
    draw_this: "Hãy vẽ:",
    undo: "Hoàn tác",
    download: "Tải xuống",
    next: "Tiếp",
    done: "Xong! Hãy tải xuống tệp.",
    leave: "Hình vẽ chưa được lưu xong trên thiết bị. Nếu rời trang, chúng có thể bị mất.",
    continue: "Tiếp tục",
    resume_note: "Đã lưu trên thiết bị này: {n} / {total}. Không thể đổi thiết bị.",
    save_failed: "Không lưu được trên thiết bị này (có thể do chế độ riêng tư). Nếu đóng trang, các hình đã vẽ sẽ mất. Hãy tải xuống thường xuyên.",
    mismatch_block: "Thiết bị vẽ không khớp với lựa chọn của bạn ({device}). Hãy tải lại trang và chọn lại thiết bị.",
    mismatch_reload: "Thiết bị vẽ không khớp với lựa chọn của bạn ({device}). Nếu bạn chọn nhầm, hãy tải lại trang và chọn lại.",
    mismatch_team: "Thiết bị vẽ không khớp với lựa chọn của bạn ({device}). Nếu bạn chọn nhầm, hãy báo cho trưởng nhóm.",
    touch_ignored_reload: "Đang ở chế độ bút: nét vẽ bằng ngón tay bị bỏ qua. Hãy dùng bút, hoặc tải lại trang và chọn lại thiết bị.",
    touch_ignored_team: "Đang ở chế độ bút: nét vẽ bằng ngón tay bị bỏ qua. Hãy dùng bút. Nếu bạn chọn nhầm thiết bị, hãy báo cho trưởng nhóm.",
    reload: "Tải lại trang",
    close: "Đóng",
    lang_button: "EN",
    guide: "Hướng dẫn",
    guide_title: "Hướng dẫn",
    guide_ok: "Đã hiểu",
    guide_items: [
      "Bạn vẽ 11 ký hiệu mạch điện cho dự án của nhóm. Mỗi vòng mất khoảng 30 phút (165 hình).",
      "Chọn mã của bạn (trưởng nhóm đã gửi cho bạn) và thiết bị bạn đang dùng.",
      "Vẽ ký hiệu được yêu cầu, theo chiều ngang, có một đoạn dây ngắn ở hai bên. Vẽ với tốc độ bình thường. Đừng cố ý dừng lại.",
      "Hình mẫu ở góc cho biết ký hiệu trông như thế nào. Nếu bạn đã biết ký hiệu, bạn có thể ẩn hình mẫu.",
      "\"Hoàn tác\" xoá nét vẽ cuối cùng. \"Tiếp\" lưu hình vẽ.",
      "Bạn có thể dừng bất cứ lúc nào. Để tiếp tục, hãy mở lại trang trên cùng thiết bị và cùng trình duyệt (không dùng chế độ riêng tư hoặc ẩn danh).",
      "Cuối mỗi lần vẽ, bấm \"Tải xuống\" và tải tệp lên thư mục Google Drive của nhóm. Trên iPhone hoặc iPad, đừng để trang không dùng quá 7 ngày.",
    ],
    example_hide: "Ẩn mẫu",
    example_show: "Hiện mẫu",
    // Scene mode
    mode: "Chế độ",
    mode_main: "Chính (vẽ ký hiệu)",
    mode_scene: "Tình huống (theo từng bước)",
    test_code: "TEST (chạy thử, không lưu)",
    redo_code: "{p} – vẽ lại (không lưu)",
    redo_label: "Vẽ lại · ",
    redo_step: "Làm lại bước",
    lasso: "Khoanh vùng",
    next_step: "Bước tiếp",
    case_n: "Tình huống {n} / 8",
    timer: "Chờ: {n} giây",
    hold_hint: "**\"Giữ yên bút\"** = ở cuối nét, để bút hoặc ngón tay đứng yên khoảng 1 giây rồi mới nhấc lên.",
    wire_hint: "Vẽ mỗi ký hiệu có một đoạn dây ngắn ở hai bên, như hình mẫu.",
    wire_hint_case3: "Không vẽ trùng lên đoạn dây.",
    scene_guide_items: [
      "Bạn vẽ 88 trang ngắn cho dự án của nhóm: ký hiệu mạch điện cùng với chữ, dây dẫn và nét vẽ khác. Mất khoảng 20–30 phút.",
      "Chọn mã của bạn (trưởng nhóm đã gửi cho bạn) và thiết bị bạn đang dùng.",
      "Làm theo các bước ở phía trên, lần lượt từng bước. Bấm \"Bước tiếp\" sau mỗi bước, và \"Tiếp\" ở bước cuối. Vẽ ký hiệu theo chiều ngang, như hình mẫu.",
      "\"Giữ yên bút\" nghĩa là: ở cuối nét, để bút hoặc ngón tay đứng yên khoảng 1 giây rồi mới nhấc lên.",
      "\"Hoàn tác\" xoá nét vẽ cuối cùng. \"Làm lại bước\" xoá mọi nét của bước đang làm.",
      "Bạn có thể dừng bất cứ lúc nào. Để tiếp tục, hãy mở lại trang trên cùng thiết bị và cùng trình duyệt (không dùng chế độ riêng tư hoặc ẩn danh).",
      "Cuối mỗi lần vẽ, bấm \"Tải xuống\" và tải tệp lên thư mục Google Drive của nhóm. Trên iPhone hoặc iPad, đừng để trang không dùng quá 7 ngày.",
    ],
    // {S}, {S1}, {S2}: symbol names; {text}: the text to write; {doodle}: the doodle.
    // **...** = bold on screen (the hold instructions).
    scene_steps: {
      1: ["Vẽ một phần của {S}, rồi nhấc bút lên.", "Chờ đến khi hết giờ.", "Vẽ nốt {S}, **giữ yên bút ở cuối**."],
      2: ["Viết: {text}", "Vẽ {S} ngay cạnh chữ vừa viết, **giữ yên bút ở cuối**."],
      3: ["Vẽ một dây dẫn dài, thẳng (một đường kẻ ngang).", "Vẽ {S} nối liền vào một đầu của đoạn dây (chạm vào dây), **giữ yên bút ở cuối**."],
      4: ["Viết: {text}. Ở cuối chữ cái cuối cùng, **giữ yên bút khoảng 1 giây**."],
      5: ["Vẽ một hình {doodle} - không phải ký hiệu mạch điện, **giữ yên bút ở cuối**."],
      6: ["Vẽ {S}. Ở cuối, **giữ yên bút** nhưng để tay hơi run một chút."],
      7: ["Vẽ {S1}. **Không giữ bút.**", "Ngay sau đó, vẽ {S2} bên cạnh, **giữ yên bút ở cuối**."],
      8: ["Vẽ một đoạn dây dài nằm ngang, từ mép trái sang mép phải khung vẽ.", "Vẽ đầy đủ {S} (theo mẫu) đè lên khoảng giữa đoạn dây (không trùng), kèm đoạn dây ngắn của chính nó ở hai bên. **Không giữ bút.**", "Bấm \"Khoanh vùng\" rồi vẽ một vòng quanh {S}. Vòng cắt qua đoạn dây cũng được."],
    },
    doodles: {
      star: "ngôi sao", heart: "trái tim", cloud: "đám mây", smiley_face: "mặt cười", spiral: "hình xoắn ốc",
      house: "ngôi nhà", flower: "bông hoa", sun: "mặt trời", tree: "cái cây", fish: "con cá", zigzag: "đường ziczac",
    },
    devices: {
      tablet_pen: "Máy tính bảng + bút",
      tablet_finger: "Máy tính bảng + ngón tay",
      laptop_finger: "Laptop cảm ứng + ngón tay",
      phone_finger: "Điện thoại + ngón tay",
      laptop_mouse: "Laptop + chuột",
    },
    symbols: {
      cell: "Pin (cell)",
      battery: "Bộ pin (battery)",
      lamp: "Bóng đèn (lamp)",
      switch_open: "Công tắc mở (open switch)",
      switch_closed: "Công tắc đóng (closed switch)",
      resistor: "Điện trở (resistor)",
      resistor_variable: "Biến trở (variable resistor)",
      ammeter: "Ampe kế (ammeter)",
      voltmeter: "Vôn kế (voltmeter)",
      capacitor: "Tụ điện (capacitor)",
      diode: "Điốt (diode)",
    },
  },
  en: {
    title: "Circuit Symbol Collector",
    person_code: "Your code",
    device_pair: "Device you are using",
    round: "Round",
    round2_locked: "Round 2 is not open yet.",
    choose: "— choose —",
    start: "Start",
    draw_this: "Draw:",
    undo: "Undo",
    download: "Download",
    next: "Next",
    done: "Done! Please download the file.",
    leave: "Your drawings are not saved on this device yet. If you leave now, they may be lost.",
    continue: "Continue",
    resume_note: "Saved on this device: {n} / {total}. The device pair cannot be changed.",
    save_failed: "Saving on this device does not work (maybe private mode). If you close the page, your drawings are lost. Please download often.",
    mismatch_block: "The drawing device does not match your choice ({device}). Please reload the page and choose your device again.",
    mismatch_reload: "The drawing device does not match your choice ({device}). If you chose the wrong one, reload the page and choose again.",
    mismatch_team: "The drawing device does not match your choice ({device}). If you chose the wrong one, tell the team lead.",
    touch_ignored_reload: "Pen mode: finger strokes are ignored. Please use your pen, or reload the page and choose your device again.",
    touch_ignored_team: "Pen mode: finger strokes are ignored. Please use your pen. If you chose the wrong device, tell the team lead.",
    reload: "Reload page",
    close: "Close",
    lang_button: "VI",
    guide: "Guide",
    guide_title: "Guide",
    guide_ok: "OK",
    guide_items: [
      "You draw 11 circuit symbols for our project. One round takes about 30 minutes (165 drawings).",
      "Choose your code (the team lead sent it to you) and the device you are using.",
      "Draw the symbol shown, horizontally, with a short wire on both sides. Draw at your normal speed. Do not pause on purpose.",
      "The example picture in the corner shows the symbol. If you know the symbol, you can hide the example.",
      "\"Undo\" removes your last line. \"Next\" saves the drawing.",
      "You can stop at any time. To continue, open the page again on the same device and the same browser (not private or incognito mode).",
      "At the end of each sitting, press \"Download\" and upload the file to the team's Google Drive folder. On iPhone or iPad, do not leave the page unused for more than 7 days.",
    ],
    example_hide: "Hide example",
    example_show: "Show example",
    // Scene mode
    mode: "Mode",
    mode_main: "Main (draw symbols)",
    mode_scene: "Scene (step by step)",
    test_code: "TEST (practice, not saved)",
    redo_code: "{p} – redo (not saved)",
    redo_label: "Redo · ",
    redo_step: "Redo step",
    lasso: "Lasso",
    next_step: "Next step",
    case_n: "Case {n} / 8",
    timer: "Wait: {n} s",
    hold_hint: "**\"Hold\"** = at the end of the line, keep your pen or finger still for about 1 second, then lift it.",
    wire_hint: "Draw every symbol with a short wire on both sides, as in the example picture.",
    wire_hint_case3: "Do not draw over the wire.",
    scene_guide_items: [
      "You draw 88 short scenes for our project: circuit symbols together with text, wires and other ink. It takes about 20–30 minutes.",
      "Choose your code (the team lead sent it to you) and the device you are using.",
      "Follow the steps at the top, one by one. Press \"Next step\" after each step, and \"Next\" after the last step. Draw the symbols horizontally, as in the example picture.",
      "\"Hold\" means: at the end of the line, keep your pen or finger still for about 1 second, then lift it.",
      "\"Undo\" removes your last line. \"Redo step\" removes all lines of the current step.",
      "You can stop at any time. To continue, open the page again on the same device and the same browser (not private or incognito mode).",
      "At the end of each sitting, press \"Download\" and upload the file to the team's Google Drive folder. On iPhone or iPad, do not leave the page unused for more than 7 days.",
    ],
    // {aS}: symbol name with "a" or "an"; {S}, {S1}, {S2}: symbol names; {text}: the text to write;
    // {doodle}: the doodle with "a". **...** = bold on screen (the hold instructions).
    scene_steps: {
      1: ["Draw part of {aS}, then lift your pen.", "Wait until the timer ends.", "Finish the {S}, then **hold at the end**."],
      2: ["Write: {text}", "Draw {aS} right next to the text, then **hold at the end**."],
      3: ["Draw a long straight wire (a horizontal line).", "Draw {aS} starting at the end of the wire, touching it, then **hold at the end**."],
      4: ["Write: {text}. At the end of the last letter, **keep your pen still for about 1 second**."],
      5: ["Draw {doodle} (not a circuit symbol), then **hold at the end**."],
      6: ["Draw {aS}. At the end, **hold**, but let your hand move a little."],
      7: ["Draw {aS1}. **Do not hold.**", "Right after, draw {aS2} next to it, then **hold at the end**."],
      8: ["Draw a long wire across the whole canvas (a horizontal line).", "Draw the whole {S} on top of the middle of the wire (no need to line it up exactly), with its own short wires. **Do not hold.**", "Choose the lasso and draw a loop around the {S}. It is OK if the loop crosses the wire."],
    },
    doodles: {
      star: "a star", heart: "a heart", cloud: "a cloud", smiley_face: "a smiley face", spiral: "a spiral",
      house: "a house", flower: "a flower", sun: "a sun", tree: "a tree", fish: "a fish", zigzag: "a zigzag",
    },
    devices: {
      tablet_pen: "Tablet + pen",
      tablet_finger: "Tablet + finger",
      laptop_finger: "Touchscreen laptop + finger",
      phone_finger: "Phone + finger",
      laptop_mouse: "Laptop + mouse",
    },
    symbols: {
      cell: "cell",
      battery: "battery",
      lamp: "lamp",
      switch_open: "open switch",
      switch_closed: "closed switch",
      resistor: "resistor",
      resistor_variable: "variable resistor",
      ammeter: "ammeter",
      voltmeter: "voltmeter",
      capacitor: "capacitor",
      diode: "diode",
    },
  },
};

// ---------------------------------------------------------------- state

let lang = "vi";
try { lang = localStorage.getItem("lang") === "en" ? "en" : "vi"; } catch (e) { /* storage blocked: keep default */ }

const session = {
  mode: "main",     // "main" or "scene"
  person: "",
  devicePair: "",
  round: 1,         // main mode only
  order: [],        // main: mixed list of labels (165); scene: list of canvas plans (88), see makeScenePlan
  drawings: [],     // saved drawings (main) or canvases (scene)
};

// The drawing in progress: { startedAt, t0, canvas, pageStyle, strokes, undoCount, exampleSeen }.
// Scene mode adds: step (index of the current step), lasso (the loop or null), lassoArmed.
let current = null;
let sceneTimer = null;       // scene mode, case 1: the countdown interval
let activeStroke = null;     // the stroke being drawn right now
let activePointerId = null;  // only one pointer is followed at a time
let warnedThisSession = false;   // the closable device warning is shown at most once per session
let penSeen = false;             // tablet + pen: a pen stroke has started in this session
let ignoredTouchRun = 0;         // tablet + pen: ignored touches in a row (reset by a pen stroke)
let touchWarningPending = false; // show the "touch ignored" message when that touch ends

// Example picture: the show/hide choice is remembered on the device (shown by default).
let exampleVisible = true;
try { exampleVisible = localStorage.getItem("exampleVisible") !== "false"; } catch (e) { /* keep default */ }
const exampleOk = {};   // label -> true when its picture has loaded (a picture that fails is never shown)

// ---------------------------------------------------------------- small helpers

const $ = (id) => document.getElementById(id);

function pad(n, size) { return String(n).padStart(size || 2, "0"); }

// Local time with offset, e.g. 2026-11-25T14:02:11+07:00
function toLocalISO(date) {
  const off = -date.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const abs = Math.abs(off);
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
    "T" + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds()) +
    sign + pad(Math.floor(abs / 60)) + ":" + pad(abs % 60);
}

function shuffle(list) {   // Fisher-Yates
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function isScene() { return session.mode === "scene"; }

// Number of drawings (main) or canvases (scene) in the current session.
// A TEST run of scene mode (never saved, no progress messages).
function isTest() { return isScene() && session.person === SCENE_TEST_CODE; }
// A redo run of scene mode (never saved, no progress messages), or null.
function redoRun() { return isScene() ? SCENE_REDO[session.person] || null : null; }
function isUnsaved() { return isTest() || !!redoRun(); }
// The person code saved in the data (a redo run saves the person it belongs to).
function personCode() { return redoRun() ? redoRun().person : session.person; }
function sessionTotal() {
  if (!isScene()) return TOTAL;
  if (isTest()) return SCENE_TEST_TOTAL;
  return redoRun() ? redoRun().items.length : SCENE_TOTAL;
}

// One canvas of a redo run: the same case, symbols and prompt as the old canvas.
function redoItem(oldId, sceneCase, labels, prompt) {
  return { case: sceneCase, symbols: labels.map((l, i) => ({ group: i + 1, label: l })), prompt: prompt, redo_of: oldId };
}

// Fill {name} placeholders in a text.
function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (values[k] !== undefined ? values[k] : m));
}

// Put a text into an element; parts between ** and ** are shown bold. Built with text nodes,
// never innerHTML, so a text may contain any character (for example "<").
function setRichText(el, text) {
  el.replaceChildren();
  String(text).split("**").forEach((part, k) => {
    if (!part) return;
    if (k % 2 === 1) {
      const b = document.createElement("b");
      b.textContent = part;
      el.appendChild(b);
    } else {
      el.appendChild(document.createTextNode(part));
    }
  });
}

// Saved device names are always English (requirements, section 7).
function deviceFromPointerType(type) {
  if (type === "mouse") return "mouse";
  if (type === "pen") return "stylus";
  if (type === "touch") return "finger";
  return "unknown";
}

// ---------------------------------------------------------------- saving on the device (IndexedDB)

// Two stores. "sessions" has one small record per person + round (device pair, order of the symbols,
// number of saved drawings) and the record "__last" (last choice, used to pre-fill the start screen).
// "drawings" has one record per saved drawing. After each drawing only that drawing is written,
// together with the session record, in one transaction (all or nothing).
const DB_NAME = "circuit-symbol-collector";
const STORE_SESSIONS = "sessions";
const STORE_DRAWINGS = "drawings";
const LAST_KEY = "__last";

let db = null;               // null = saving on the device does not work
let storageOk = true;        // false after a failed save: no more saving, the person is warned
let pendingSaves = 0;        // saves that are not finished yet
let saveQueue = Promise.resolve();    // saves run one after another, in order
let storageReady = Promise.resolve(); // resolved when the database is open and the start screen is pre-filled
let savedMeta = null;        // saved session of the person + round chosen on the start screen
let savedRound2 = false;     // the chosen person has a round 2 session saved on this device
let refreshToken = 0;        // so that an old lookup cannot overwrite a newer one

// Main mode: one session per person + round (P3_r1). Scene mode: one session per person (O1_scene).
// Drawing ids start with this key, for example P3_r1_0001 and O1_scene_001.
function sessionKey(person, round, mode) {
  return mode === "scene" ? person + "_scene" : person + "_r" + round;
}

function requestToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("aborted"));
  });
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error("no IndexedDB")); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE_SESSIONS, { keyPath: "key" });
      req.result.createObjectStore(STORE_DRAWINGS, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function timeoutAfter(ms) {
  return new Promise((resolve, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

function getSessionRecord(key) {
  return requestToPromise(db.transaction(STORE_SESSIONS).objectStore(STORE_SESSIONS).get(key));
}

// The saved session of one person + round: its record and all its drawings, in order.
async function loadSession(key) {
  const tx = db.transaction([STORE_SESSIONS, STORE_DRAWINGS]);
  const range = IDBKeyRange.bound(key + "_", key + "_￿");   // ids look like P1_r1_0001
  const [meta, drawings] = await Promise.all([
    requestToPromise(tx.objectStore(STORE_SESSIONS).get(key)),
    requestToPromise(tx.objectStore(STORE_DRAWINGS).getAll(range)),
  ]);
  if (!meta) return null;
  drawings.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { meta: meta, drawings: drawings };
}

// Called after a drawing is added to session.drawings. The person does not wait for it.
function persistDrawing(drawing) {
  if (!db || !storageOk || isUnsaved()) return;   // a TEST or redo run is never saved on the device
  const meta = {
    key: sessionKey(session.person, session.round, session.mode),
    mode: session.mode,
    person: session.person,
    devicePair: session.devicePair,
    round: isScene() ? null : session.round,
    order: session.order,
    count: session.drawings.length,
    updatedAt: toLocalISO(new Date()),
  };
  const last = { key: LAST_KEY, mode: session.mode, person: session.person, devicePair: session.devicePair,
    round: isScene() ? 1 : session.round };
  pendingSaves++;
  saveQueue = saveQueue.then(async () => {
    const tx = db.transaction([STORE_SESSIONS, STORE_DRAWINGS], "readwrite");
    tx.objectStore(STORE_DRAWINGS).put(drawing);
    tx.objectStore(STORE_SESSIONS).put(meta);
    tx.objectStore(STORE_SESSIONS).put(last);
    await transactionDone(tx);
  }).catch(() => {
    storageOk = false;           // for example the storage is full: stop saving, warn the person
    updateStorageNotes();
  }).finally(() => { pendingSaves--; });
}

function updateStorageNotes() {
  const text = TEXT[lang].save_failed;
  $("storage-note").textContent = text;
  $("save-note").textContent = text;
  $("storage-note").classList.toggle("hidden", storageOk);
  $("save-note").classList.toggle("hidden", storageOk);
}

// Start screen: is there a saved session for the chosen person + round?
// It also checks whether the person has a saved round 2 session: that one can always continue,
// even if the team lead has closed round 2 again (user, 20 Nov).
async function refreshSelection() {
  const token = ++refreshToken;
  const mode = $("mode-select").value;
  const person = $("person-select").value;
  let r2 = null;
  if (db && person && mode === "main") {
    try { r2 = await getSessionRecord(sessionKey(person, 2, "main")); } catch (e) { r2 = null; }
  }
  if (token !== refreshToken) return;
  savedRound2 = !!r2;
  updateRoundOption();                     // may move the choice back to round 1
  const round = $("round-select").value;
  let meta = null;
  if (mode === "main" && round === "2") {
    meta = r2;
  } else if (db && person) {
    try { meta = await getSessionRecord(sessionKey(person, round, mode)); } catch (e) { meta = null; }
  }
  if (token !== refreshToken) return;
  if (!meta && savedMeta) $("device-select").value = "";   // do not keep the locked device of another session
  savedMeta = meta || null;
  updateStartButton();
}

function initStorage() {
  storageReady = Promise.race([openDb(), timeoutAfter(4000)])
    .then((d) => { db = d; })
    .catch(() => { db = null; storageOk = false; })
    .then(async () => {
      updateStorageNotes();
      if (!db) return;
      try {
        const last = await getSessionRecord(LAST_KEY);
        if (last && !$("person-select").value) {          // pre-fill with the last choice
          if (last.mode === "scene") { $("mode-select").value = "scene"; fillSelects(); }
          if (codesFor($("mode-select").value).includes(last.person)) $("person-select").value = last.person;
          if (DEVICE_PAIRS.includes(last.devicePair)) $("device-select").value = last.devicePair;
          $("round-select").value = String(last.round);   // refreshSelection moves it back to 1 if round 2 is not allowed
        }
        await refreshSelection();
      } catch (e) { /* the start screen stays empty */ }
    });
}

// ---------------------------------------------------------------- progress to the Google Sheet

// After every saved drawing, a small message (person code, mode, round, count, time; never drawings
// or names) goes into a waiting list. The list is sent to the Apps Script web app, which adds one row
// per message to the Sheet. If sending fails (no internet, Google down), the list stays on the device
// (localStorage) and is sent again: after the next drawing, when the internet comes back, or when
// the page is opened again. Sending never blocks drawing and never shows a message.
const PROGRESS_QUEUE_KEY = "progressQueue";
let progressQueue = [];
let progressSending = false;

try {
  const q = JSON.parse(localStorage.getItem(PROGRESS_QUEUE_KEY) || "[]");
  if (Array.isArray(q)) progressQueue = q;
} catch (e) { progressQueue = []; }   // storage blocked: the list lives in memory only

function storeProgressQueue() {
  try { localStorage.setItem(PROGRESS_QUEUE_KEY, JSON.stringify(progressQueue)); } catch (e) { /* ignore */ }
}

function queueProgress() {
  if (!PROGRESS_URL || isUnsaved()) return;     // a TEST or redo run sends no progress
  progressQueue.push({
    person: session.person,
    mode: session.mode,
    round: isScene() ? null : session.round,      // scene mode has no round
    count: session.drawings.length,
    total: sessionTotal(),
    time: toLocalISO(new Date()),
  });
  if (progressQueue.length > PROGRESS_QUEUE_MAX) progressQueue = progressQueue.slice(-PROGRESS_QUEUE_MAX);
  storeProgressQueue();
  sendProgress();
}

// Send the whole waiting list in one request. Only one request runs at a time.
async function sendProgress() {
  if (!PROGRESS_URL || progressSending || progressQueue.length === 0) return;
  if (navigator.onLine === false) return;            // the "online" event sends it later
  progressSending = true;
  const batch = progressQueue.slice();
  const controller = window.AbortController ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), PROGRESS_TIMEOUT_MS) : null;
  let ok = false;
  try {
    // text/plain, not application/json: Apps Script does not answer the browser's CORS preflight check.
    const res = await fetch(PROGRESS_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ messages: batch }),
      redirect: "follow",
      signal: controller ? controller.signal : undefined,
    });
    const answer = await res.json();
    ok = !!answer && answer.ok === true;
  } catch (e) {
    ok = false;                                       // try again later
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (ok) {
    // Remove only the messages that were sent; new ones may have arrived during the request.
    progressQueue = progressQueue.slice(batch.length);
    storeProgressQueue();
  }
  progressSending = false;
  if (ok && progressQueue.length > 0) sendProgress();
}

window.addEventListener("online", sendProgress);

// ---------------------------------------------------------------- round 2 switch from the Sheet

// The last answer of the web app, remembered on the device (closed by default).
let round2Open = false;
try { round2Open = localStorage.getItem(ROUND2_KEY) === "true"; } catch (e) { /* keep closed */ }
let round2Checking = false;

// Round 2 can be chosen when the team lead has opened it, or when the chosen person already has
// a round 2 session saved on this device.
function round2Allowed() { return round2Open || savedRound2; }

// Ask the web app. If it cannot be reached or answers something unexpected, the last answer stays.
async function checkRound2() {
  if (!PROGRESS_URL || round2Checking) return;
  if (navigator.onLine === false) return;            // the "online" event asks again later
  round2Checking = true;
  const controller = window.AbortController ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), ROUND2_TIMEOUT_MS) : null;
  try {
    // A simple GET: no CORS preflight check is needed.
    const res = await fetch(PROGRESS_URL + "?q=round2", {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: controller ? controller.signal : undefined,
    });
    const answer = await res.json();
    if (answer && answer.ok === true && typeof answer.round2_open === "boolean") {
      round2Open = answer.round2_open;
      try { localStorage.setItem(ROUND2_KEY, String(round2Open)); } catch (e) { /* ignore */ }
      refreshSelection();                            // updates the round list and the start button
    }
  } catch (e) {
    /* keep the last answer */
  } finally {
    if (timer) clearTimeout(timer);
    round2Checking = false;
  }
}

window.addEventListener("online", checkRound2);

// ---------------------------------------------------------------- texts on screen

function applyLanguage() {
  const t = TEXT[lang];
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => { setRichText(el, t[el.dataset.i18n]); });
  $("lang-btn").textContent = t.lang_button;
  fillSelects();
  updateStorageNotes();
  if (!$("draw-screen").classList.contains("hidden")) {
    showLabel();
    // Scene mode: the step texts change length with the language, so fit the canvas again
    // only if nothing is drawn yet (the saved coordinates must match the saved canvas size).
    if (isScene() && current && current.strokes.length === 0 && !current.lasso && current.step === 0) newDrawing(true);
  }
  renderGuide();
  updateExample();
  updateButtons();
}

function codesFor(mode) { return mode === "scene" ? SCENE_CODES : PERSON_CODES; }

function fillSelects() {
  const t = TEXT[lang];
  const mode = $("mode-select").value || "main";
  const person = $("person-select").value;
  const device = $("device-select").value;

  $("mode-select").innerHTML = "";
  $("mode-select").add(new Option(t.mode_main, "main"));
  $("mode-select").add(new Option(t.mode_scene, "scene"));
  $("mode-select").value = mode;
  $("round-field").classList.toggle("hidden", mode === "scene");

  $("person-select").innerHTML = "";
  $("person-select").add(new Option(t.choose, ""));
  codesFor(mode).forEach((c) => $("person-select").add(new Option(c === SCENE_TEST_CODE ? t.test_code : SCENE_REDO[c] ? t.redo_code.replace("{p}", SCENE_REDO[c].person) : c, c)));
  $("person-select").value = codesFor(mode).includes(person) ? person : "";

  $("device-select").innerHTML = "";
  $("device-select").add(new Option(t.choose, ""));
  DEVICE_PAIRS.forEach((d) => $("device-select").add(new Option(t.devices[d], d)));
  $("device-select").value = device;

  const round = $("round-select").value || "1";
  $("round-select").innerHTML = "";
  $("round-select").add(new Option("1", "1"));
  $("round-select").add(new Option("2", "2"));
  $("round-select").value = round;
  updateRoundOption();
  updateStartButton();
}

// Round 2 in the list: enabled only when it is allowed. If it is chosen but not allowed, go back to 1.
function updateRoundOption() {
  const allowed = round2Allowed();
  const select = $("round-select");
  if (select.options.length > 1) select.options[1].disabled = !allowed;
  if (!allowed && select.value === "2") select.value = "1";
  $("round-note").classList.toggle("hidden", allowed || $("mode-select").value === "scene");
}

// The mode changes the list of codes and hides the round in scene mode.
function onModeChange() {
  fillSelects();
  refreshSelection();
}

// Start screen state. A saved session of the chosen person + round locks the device pair
// and turns Start into Continue.
function updateStartButton() {
  const t = TEXT[lang];
  const device = $("device-select");
  if (savedMeta) {
    device.value = savedMeta.devicePair;
    device.disabled = true;
  } else {
    device.disabled = false;
  }
  $("start-btn").disabled = !($("person-select").value && device.value);
  $("start-btn").textContent = savedMeta ? t.continue : t.start;
  const note = $("resume-note");
  note.classList.toggle("hidden", !savedMeta);
  const total = $("mode-select").value === "scene" ? SCENE_TOTAL : TOTAL;
  if (savedMeta) note.textContent = t.resume_note.replace("{n}", savedMeta.count).replace("{total}", total);
}

function showLabel() {
  const t = TEXT[lang];
  const i = session.drawings.length;
  const total = sessionTotal();
  $("draw-this").classList.toggle("hidden", isScene());
  $("step-panel").classList.toggle("hidden", !isScene());
  $("redo-step-btn").classList.toggle("hidden", !isScene());
  if (i >= total) {
    $("symbol-label").textContent = t.done;
    $("progress").textContent = total + " / " + total;
    $("draw-this").classList.add("hidden");
    $("step-panel").classList.add("hidden");
    $("lasso-btn").classList.add("hidden");
    return;
  }
  $("progress").textContent = (i + 1) + " / " + total;
  if (isScene()) {
    const plan = session.order[i];
    $("symbol-label").textContent = (isTest() ? "TEST · " : redoRun() ? t.redo_label : "") + t.case_n.replace("{n}", plan.case);
    // The Lasso button is shown for the whole canvas of case 8 (it works only in the lasso step),
    // so the button row does not change while the person draws.
    $("lasso-btn").classList.toggle("hidden", plan.case !== 8);
    renderSteps();
  } else {
    $("symbol-label").textContent = t.symbols[session.order[i]];
    $("lasso-btn").classList.add("hidden");
  }
}

// ---------------------------------------------------------------- scene mode: plan and steps

// The 88 canvases of one person, case by case (case 1 first); inside each case the symbols,
// texts and doodles are in random order. Case 7: the 11 symbols are shuffled and each one is
// paired with the next one (the last with the first), so every symbol is S1 once and S2 once.
function makeScenePlan() {
  const plan = [];
  for (let c = 1; c <= SCENE_CASE_COUNT; c++) {
    const syms = shuffle(SYMBOLS);
    const texts2 = shuffle(SCENE_TEXTS_CASE2);
    const texts4 = shuffle(SCENE_TEXTS_CASE4);
    const doodles = shuffle(SCENE_DOODLES);
    const items = [];
    for (let i = 0; i < SYMBOLS.length; i++) {
      let symbols = [{ group: 1, label: syms[i] }];
      let prompt = null;
      if (c === 2) prompt = texts2[i];
      if (c === 4) { symbols = []; prompt = texts4[i]; }
      if (c === 5) { symbols = []; prompt = doodles[i]; }
      if (c === 7) symbols = [{ group: 1, label: syms[i] }, { group: 2, label: syms[(i + 1) % syms.length] }];
      items.push({ case: c, symbols: symbols, prompt: prompt });
    }
    plan.push(...(c === 7 ? shuffle(items) : items));   // case 7: the pairs in random order too
  }
  return plan;
}

// TEST run: the first canvas of each case of a normal plan, so 1 canvas per case, cases in order.
function makeTestPlan() {
  const full = makeScenePlan();
  const plan = [];
  for (let c = 1; c <= SCENE_CASE_COUNT; c++) plan.push(full.find((p) => p.case === c));
  return plan;
}

function currentPlan() {
  if (!isScene() || session.drawings.length >= sessionTotal()) return null;
  return session.order[session.drawings.length];
}

function currentSteps() {
  const plan = currentPlan();
  return plan ? SCENE_CASES[plan.case] : [];
}

function currentStepDef() {
  if (!current) return null;
  return currentSteps()[current.step] || null;
}

function isLastStep() { return !!current && current.step === currentSteps().length - 1; }

// A symbol name inside a step text. English adds "a" or "an" for {aS}; Vietnamese starts lower case.
function symbolName(label) {
  const name = TEXT[lang].symbols[label];
  return lang === "vi" ? name.charAt(0).toLowerCase() + name.slice(1) : name;
}

function withArticle(name) { return (/^[aeiou]/i.test(name) ? "an " : "a ") + name; }

function stepTexts(plan) {
  const t = TEXT[lang];
  const values = {};
  const s1 = plan.symbols[0] ? symbolName(plan.symbols[0].label) : "";
  const s2 = plan.symbols[1] ? symbolName(plan.symbols[1].label) : "";
  values.S = s1; values.aS = withArticle(s1);
  values.S1 = s1; values.aS1 = withArticle(s1);
  values.S2 = s2; values.aS2 = withArticle(s2);
  values.text = plan.prompt || "";
  values.doodle = plan.case === 5 ? t.doodles[plan.prompt] : "";
  return t.scene_steps[plan.case].map((text) => fill(text, values));
}

// The step list: all steps of the canvas, the current one marked with a color.
function renderSteps() {
  const plan = currentPlan();
  const list = $("step-list");
  list.innerHTML = "";
  // The wire hint is shown only on canvases with a symbol (not cases 4 and 5).
  $("wire-hint").classList.toggle("hidden", !plan || plan.symbols.length === 0);
  if (!plan) return;
  // Case 3: the wire of step 1 is already the wire on one side of the symbol.
  setRichText($("wire-hint"), plan.case === 3 ? TEXT[lang].wire_hint_case3 : TEXT[lang].wire_hint);
  const step = current ? current.step : 0;
  stepTexts(plan).forEach((text, k) => {
    const li = document.createElement("li");
    setRichText(li, text);
    if (k < step) li.className = "done";
    if (k === step) li.className = "now";
    list.appendChild(li);
  });
}

// Strokes of the current step (scene mode).
function stepHasInk() {
  return !!current && current.strokes.some((s) => s.step === current.step + 1);
}

// Case 1: the long pause. Drawing is blocked; at the end, the next step starts by itself.
function startSceneTimer() {
  stopSceneTimer();
  const end = performance.now() + SCENE_LONG_PAUSE_MS;
  const overlay = $("timer-overlay");
  const tick = () => {
    const left = Math.max(0, end - performance.now());
    overlay.textContent = TEXT[lang].timer.replace("{n}", Math.ceil(left / 1000));
    if (left <= 0) {
      stopSceneTimer();
      current.step += 1;
      renderSteps();
      updateExample();
      updateButtons();
    }
  };
  overlay.classList.remove("hidden");
  tick();
  sceneTimer = setInterval(tick, 200);
}

function stopSceneTimer() {
  if (sceneTimer) clearInterval(sceneTimer);
  sceneTimer = null;
  $("timer-overlay").classList.add("hidden");
}

// ---------------------------------------------------------------- example picture

// Load all pictures once at the start, so they appear at once and the page knows which ones work.
function preloadExamples() {
  SYMBOLS.forEach((label) => {
    const img = new Image();
    img.onload = () => { exampleOk[label] = true; updateExample(); };
    img.onerror = () => { exampleOk[label] = false; updateExample(); };
    img.src = EXAMPLE_DIR + label + ".png";
  });
}

// Is the example picture of the current symbol on the screen right now?
function exampleOnScreen() {
  const label = currentLabel();
  return !!label && exampleOk[label] === true && exampleVisible &&
    !$("draw-screen").classList.contains("hidden");
}

// The symbol whose example is shown. Scene mode: the symbol of the current step's group
// (case 7: S1 in step 1, S2 in step 2), otherwise the canvas's symbol; none in cases 4 and 5.
function currentLabel() {
  if (!current || session.drawings.length >= sessionTotal()) return null;
  if (!isScene()) return session.order[session.drawings.length];
  const plan = currentPlan();
  const def = currentStepDef();
  const g = def && def.group ? plan.symbols.find((s) => s.group === def.group) : null;
  const sym = g || plan.symbols[0];
  return sym ? sym.label : null;
}

// Show the example of the current symbol, or the collapsed box, or nothing.
// It also records whether the picture was on the screen during this drawing (example_shown).
function updateExample() {
  const label = currentLabel();
  const box = $("example-box");
  const t = TEXT[lang];
  if (!label || !exampleOk[label] || $("draw-screen").classList.contains("hidden")) {
    box.classList.add("hidden");
    return;
  }
  const src = EXAMPLE_DIR + label + ".png";
  if ($("example-img").getAttribute("src") !== src) $("example-img").setAttribute("src", src);
  box.classList.remove("hidden");
  box.classList.toggle("collapsed", !exampleVisible);
  $("example-btn").textContent = exampleVisible ? t.example_hide : t.example_show;
  // example_shown: true if the picture was on the screen at any moment while the person drew,
  // that is from the first stroke of this drawing until Next (see also onPointerDown).
  if (exampleVisible && current.t0 !== null) current.exampleSeen = true;
}

function onToggleExample() {
  exampleVisible = !exampleVisible;
  try { localStorage.setItem("exampleVisible", String(exampleVisible)); } catch (e) { /* ignore */ }
  updateExample();
}

// ---------------------------------------------------------------- guide

function renderGuide() {
  const list = $("guide-list");
  list.innerHTML = "";
  // The guide of the mode on screen: the drawing screen's mode, or the mode chosen on the start screen.
  const onDraw = !$("draw-screen").classList.contains("hidden");
  const mode = onDraw ? session.mode : $("mode-select").value;
  const items = mode === "scene" ? TEXT[lang].scene_guide_items : TEXT[lang].guide_items;
  items.forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    list.appendChild(li);
  });
}

function openGuide() { renderGuide(); $("guide-screen").classList.remove("hidden"); }
function closeGuide() { $("guide-screen").classList.add("hidden"); }

// ---------------------------------------------------------------- device check

// Does this stroke device NOT fit the chosen device pair?
function deviceMismatch(strokeDevice) {
  const fits = DEVICE_FITS[strokeDevice];
  if (!fits) return false;                 // unknown device: no message
  return !fits.includes(session.devicePair);
}

// Big message in the middle of the screen, in the page language.
// textKey: which text to show. canClose: true = Close button, false = Reload button only.
function showDeviceModal(textKey, canClose) {
  const t = TEXT[lang];
  $("modal-text").textContent = t[textKey].replace("{device}", t.devices[session.devicePair]);
  const btn = $("modal-btn");
  btn.textContent = canClose ? t.close : t.reload;
  // The message often appears when a finger lifts. The tap that follows must not press the button
  // by accident, so the button works only after a short moment.
  const shownAt = performance.now();
  const action = canClose ? hideDeviceModal : () => location.reload();
  btn.onclick = () => { if (performance.now() - shownAt >= MODAL_BUTTON_DELAY_MS) action(); };
  $("device-modal").classList.remove("hidden");
}

function hideDeviceModal() {
  $("device-modal").classList.add("hidden");
}

// Called when a stroke has ended (never during the stroke, so the line stays visible).
function handleDeviceMismatch(stroke) {
  const noDrawingSaved = session.drawings.length === 0;

  if (DEVICE_CHECK_BLOCKS && noDrawingSaved) {
    // Stop: the wrong stroke is not kept, and the person must reload and choose again.
    if (stroke.isLasso) {
      current.lasso = null;
    } else {
      const i = current.strokes.indexOf(stroke);
      if (i >= 0) current.strokes.splice(i, 1);
    }
    resetTimeIfEmpty();
    redrawAll();
    updateButtons();
    showDeviceModal("mismatch_block", false);
    return;
  }

  // Warning: the stroke is kept. Shown once per session.
  if (!warnedThisSession) {
    warnedThisSession = true;
    showDeviceModal(noDrawingSaved ? "mismatch_reload" : "mismatch_team", true);
  }
}

function updateButtons() {
  const t = TEXT[lang];
  const finished = session.drawings.length >= sessionTotal();
  const hasInk = !!current && current.strokes.length > 0;
  $("download-btn").disabled = session.drawings.length === 0;
  if (!isScene()) {
    $("next-btn").textContent = t.next;
    $("next-btn").disabled = finished || !hasInk;
    $("undo-btn").disabled = finished || !hasInk;
    return;
  }
  // Scene mode. Next: "Next step" until the last step, then "Next" (saves the canvas).
  // It works when the current step has ink (or a loop in the lasso step); never during the timer.
  const def = finished ? null : currentStepDef();
  const timer = !!def && def.kind === "timer";
  const lassoStep = !!def && def.kind === "lasso";
  const stepDone = !!def && (lassoStep ? !!current.lasso : def.kind === "ink" && stepHasInk());
  $("next-btn").textContent = !finished && !isLastStep() ? t.next_step : t.next;
  $("next-btn").disabled = finished || !stepDone;
  $("undo-btn").disabled = finished || timer || !(hasInk || (current && current.lasso));
  $("redo-step-btn").disabled = finished || timer || !(lassoStep ? !!current.lasso : stepHasInk());
  $("lasso-btn").disabled = finished || !lassoStep;
  $("lasso-btn").classList.toggle("active", lassoStep && !!current.lassoArmed);
}

// ---------------------------------------------------------------- canvas

const canvas = $("canvas");
const ctx = canvas.getContext("2d");

// The canvas fills the free space. Its size is fixed when a new drawing starts,
// so the saved coordinates always match the saved canvas size.
function setupCanvas() {
  canvas.style.width = "";
  canvas.style.height = "";
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  setInk(ctx);
  return { width: w, height: h };
}

function setInk(c) {
  c.lineWidth = INK_WIDTH;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = INK_COLOR;
  c.fillStyle = INK_COLOR;
  if (c.setLineDash) c.setLineDash([]);
}

// Page style: a CSS class on the canvas element. It is not drawn into the canvas pixels.
function setPageStyle(style) {
  PAGE_STYLES.forEach((s) => canvas.classList.toggle("page-" + s, s === style));
}

function randomPageStyle() {
  return PAGE_STYLES[Math.floor(Math.random() * PAGE_STYLES.length)];
}

// keepStyle: true when the same drawing is only fitted again (window resize), so the style does not change.
function newDrawing(keepStyle) {
  const keep = keepStyle && current;
  stopSceneTimer();
  if (isScene()) {
    // The step list is filled before the canvas size is fixed, because its height takes space.
    current = null;
    renderSteps();
  }
  const size = setupCanvas();
  const pageStyle = keep ? keep.pageStyle : randomPageStyle();
  const exampleSeen = keep ? keep.exampleSeen : false;
  setPageStyle(pageStyle);
  current = { startedAt: null, t0: null, canvas: size, pageStyle: pageStyle, strokes: [], undoCount: 0,
    exampleSeen: exampleSeen };
  if (isScene()) {
    current.step = 0;
    current.lasso = null;
    current.lassoArmed = false;
    renderSteps();
  }
  activeStroke = null;
  activePointerId = null;
  updateExample();
  updateButtons();
}

// When nothing is left on the canvas, time starts again at the next first touch.
function resetTimeIfEmpty() {
  if (current.strokes.length === 0 && !current.lasso) { current.t0 = null; current.startedAt = null; }
}

function pointFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left - canvas.clientLeft;
  const y = e.clientY - rect.top - canvas.clientTop;
  // Time: milliseconds from the first touch of this drawing.
  const t = Math.round(e.timeStamp - current.t0);
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, t];
}

// Remove the stroke that is being drawn right now (used when a pen replaces a palm touch).
function dropActiveStroke() {
  if (activeStroke.isLasso) {
    current.lasso = current.previousLasso || null;   // a palm loop must not replace the real loop
  } else {
    const i = current.strokes.indexOf(activeStroke);
    if (i >= 0) current.strokes.splice(i, 1);
  }
  resetTimeIfEmpty();
  activeStroke = null;
  activePointerId = null;
  redrawAll();
  updateButtons();
}

function onPointerDown(e) {
  if (!current) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (session.drawings.length >= sessionTotal()) return;

  // Scene mode: no drawing during the timer; in the lasso step, only after "Lasso" is chosen.
  const def = isScene() ? currentStepDef() : null;
  if (def && (def.kind === "timer" || (def.kind === "lasso" && !current.lassoArmed))) {
    e.preventDefault();
    return;
  }

  const penMode = session.devicePair === "tablet_pen";

  if (activePointerId !== null) {
    // Pen priority (tablet + pen): a pen replaces a touch stroke that is still active (a palm).
    if (penMode && e.pointerType === "pen" && activeStroke && activeStroke.device === "finger") {
      dropActiveStroke();
    } else {
      return;                                           // one pointer at a time
    }
  }

  if (penMode) {
    if (e.pointerType === "pen") {
      penSeen = true;
      ignoredTouchRun = 0;
    } else if (e.pointerType === "touch" && penSeen) {
      // Palm rejection: touches are ignored after the first pen stroke.
      e.preventDefault();
      if (e.isPrimary) {
        ignoredTouchRun += 1;
        if (ignoredTouchRun >= IGNORED_TOUCH_LIMIT) {
          ignoredTouchRun = 0;
          touchWarningPending = true;                    // shown when this touch ends
        }
      }
      return;
    }
  }

  e.preventDefault();

  if (current.t0 === null) {
    current.t0 = e.timeStamp;
    current.startedAt = toLocalISO(new Date());
  }
  activePointerId = e.pointerId;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not critical */ }

  if (exampleOnScreen()) current.exampleSeen = true;   // example_shown (requirements, section 5)

  const device = deviceFromPointerType(e.pointerType);
  if (def && def.kind === "lasso") {
    // The loop is kept apart from the strokes; a new loop replaces the old one.
    current.previousLasso = current.lasso;
    activeStroke = { device: device, points: [pointFromEvent(e)], isLasso: true };
    current.lasso = activeStroke;
    redrawAll();
    setLasso(ctx);
    updateButtons();
    return;
  }
  if (def) {
    // Scene mode: each stroke knows its step (1, 2, 3) and its true group (1, 2, or null = not a symbol).
    activeStroke = { device: device, step: current.step + 1, group: def.group, points: [pointFromEvent(e)] };
  } else {
    activeStroke = { device: device, points: [pointFromEvent(e)] };
  }
  current.strokes.push(activeStroke);

  const p = activeStroke.points[0];
  ctx.beginPath();
  ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2);   // a dot, so a single tap is visible
  ctx.fill();
  updateButtons();
}

// Dashed line in the lasso color, on screen only.
function setLasso(c) {
  c.lineWidth = 2;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = LASSO_COLOR;
  c.setLineDash([8, 6]);
}

function drawLasso(c, loop) {
  if (!loop || loop.points.length < 2) return;
  c.save();
  setLasso(c);
  const pts = loop.points;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.stroke();
  c.restore();
}

function onPointerMove(e) {
  if (e.pointerId !== activePointerId || !activeStroke) return;
  e.preventDefault();
  const pts = activeStroke.points;
  const prev = pts[pts.length - 1];
  const p = pointFromEvent(e);
  pts.push(p);
  ctx.beginPath();
  ctx.moveTo(prev[0], prev[1]);
  ctx.lineTo(p[0], p[1]);
  ctx.stroke();
}

function onPointerEnd(e) {
  if (touchWarningPending && e.pointerType === "touch" && e.isPrimary) {
    touchWarningPending = false;
    showDeviceModal(session.drawings.length === 0 ? "touch_ignored_reload" : "touch_ignored_team", true);
  }
  if (e.pointerId !== activePointerId) return;
  if (e.type === "pointerup" && activeStroke) {
    const pts = activeStroke.points;
    const prev = pts[pts.length - 1];
    const p = pointFromEvent(e);
    if (p[0] !== prev[0] || p[1] !== prev[1] || p[2] !== prev[2]) {
      pts.push(p);
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
  }
  const finished = activeStroke;
  activeStroke = null;
  activePointerId = null;
  if (finished && finished.isLasso) {
    setInk(ctx);
    if (finished.points.length < 3) current.lasso = current.previousLasso || null;   // a tap is not a loop
    current.previousLasso = null;
    resetTimeIfEmpty();
    redrawAll();
    updateButtons();
  }
  if (finished && deviceMismatch(finished.device)) handleDeviceMismatch(finished);
}

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerEnd);
canvas.addEventListener("pointercancel", onPointerEnd);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
// No zoom anywhere on the page (requirements: no zoom). Double-tap zoom is stopped in style.css
// (touch-action). Pinch zoom on iOS: Safari ignores user-scalable=no, so the gesture events are
// cancelled, and a move with two or more fingers is cancelled too.
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("gesturechange", (e) => e.preventDefault());
document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

// If the window changes size before the first stroke, fit the canvas again.
window.addEventListener("resize", () => {
  if ($("draw-screen").classList.contains("hidden")) return;
  if (current && current.strokes.length === 0 && !current.lasso && !current.step) newDrawing(true);
});

// ---------------------------------------------------------------- buttons

function saveDrawing() {
  const i = session.drawings.length;
  if (isScene()) {
    // Scene canvas (requirements, section 9). No round and no picture.
    const plan = session.order[i];
    const canvasRecord = {
      id: personCode() + (redoRun() ? "_redo_" : "_scene_") + pad(i + 1, 3),
      person: personCode(),
      device_pair: session.devicePair,
      case: plan.case,
      started_at: current.startedAt,
      canvas: current.canvas,
      page_style: current.pageStyle,
      example_shown: current.exampleSeen,
      undo_count: current.undoCount,
      prompt: plan.prompt,
      symbols: plan.symbols,
      strokes: current.strokes.map((s) => ({ device: s.device, step: s.step, group: s.group, points: s.points })),
      lasso: plan.case === 8 && current.lasso ? current.lasso.points : null,
    };
    if (redoRun()) canvasRecord.redo_of = plan.redo_of;
    session.drawings.push(canvasRecord);
    persistDrawing(canvasRecord);
    queueProgress();
    return;
  }
  const drawing = {
    id: session.person + "_r" + session.round + "_" + pad(i + 1, 4),
    person: session.person,
    round: session.round,
    device_pair: session.devicePair,
    label: session.order[i],
    started_at: current.startedAt,
    canvas: current.canvas,
    page_style: current.pageStyle,
    example_shown: current.exampleSeen,
    undo_count: current.undoCount,
    strokes: current.strokes,
    image: renderImage(current.canvas, current.strokes),
  };
  session.drawings.push(drawing);
  persistDrawing(drawing);
  queueProgress();
}

// The saved picture: only the strokes, black on white, at the canvas size (scale 1).
// The page style is not drawn into it. It is made from the final strokes, so it always
// matches what is left after Undo.
function renderImage(size, strokes) {
  const off = document.createElement("canvas");
  off.width = size.width;
  off.height = size.height;
  const c = off.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, off.width, off.height);
  setInk(c);
  drawStrokes(c, strokes);
  return off.toDataURL("image/png");
}

function onNext() {
  if (!current || current.strokes.length === 0 || activePointerId !== null) return;
  if (isScene()) {
    if ($("next-btn").disabled) return;
    if (!isLastStep()) {                     // go to the next step; the canvas is saved after the last one
      current.step += 1;
      current.lassoArmed = false;
      if (currentStepDef().kind === "timer") startSceneTimer();
      renderSteps();
      updateExample();
      updateButtons();
      return;
    }
  }
  saveDrawing();
  showLabel();
  if (session.drawings.length < sessionTotal()) {
    newDrawing();
  } else {
    current = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    updateExample();
    updateButtons();
  }
}

// Draw strokes on a canvas context (the ink look must already be set with setInk).
function drawStrokes(c, strokes) {
  for (const s of strokes) {
    const pts = s.points;
    c.beginPath();
    c.arc(pts[0][0], pts[0][1], c.lineWidth / 2, 0, Math.PI * 2);   // a dot, so a single tap is visible
    c.fill();
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();
  }
}

// Draw all remaining strokes again (used after Undo).
function redrawAll() {
  ctx.clearRect(0, 0, current.canvas.width, current.canvas.height);
  drawStrokes(ctx, current.strokes);
  if (current.lasso) drawLasso(ctx, current.lasso);
}

// Undo removes the last stroke. It is not saved. Times of the other strokes stay as recorded.
// Scene mode: in the lasso step, Undo first removes the loop. If the last stroke belongs to an
// earlier step, the page goes back to that step (case 1: the timer runs again after that step).
function onUndo() {
  if (!current || activePointerId !== null) return;
  if (isScene()) {
    const def = currentStepDef();
    if (!def || def.kind === "timer") return;
    if (def.kind === "lasso" && current.lasso) {
      current.lasso = null;
    } else if (current.strokes.length > 0) {
      const removed = current.strokes.pop();
      if (removed.step - 1 < current.step) {
        current.step = removed.step - 1;
        current.lassoArmed = false;
      }
    } else {
      return;
    }
    current.undoCount += 1;
    resetTimeIfEmpty();
    redrawAll();
    renderSteps();
    updateExample();
    updateButtons();
    return;
  }
  if (current.strokes.length === 0) return;
  current.strokes.pop();
  current.undoCount += 1;
  resetTimeIfEmpty();                      // nothing left: time starts again at the next first touch
  redrawAll();
  updateButtons();
}

// Scene mode: "Redo step" removes all strokes of the current step (or the loop in the lasso step).
// Earlier steps stay. It is counted in undo_count.
function onRedoStep() {
  if (!isScene() || !current || activePointerId !== null) return;
  const def = currentStepDef();
  if (!def || def.kind === "timer") return;
  if (def.kind === "lasso") {
    if (!current.lasso) return;
    current.lasso = null;
  } else {
    const before = current.strokes.length;
    current.strokes = current.strokes.filter((s) => s.step !== current.step + 1);
    if (current.strokes.length === before) return;
  }
  current.undoCount += 1;
  resetTimeIfEmpty();
  redrawAll();
  updateButtons();
}

// Scene mode, lasso step: the next stroke is the loop.
function onLasso() {
  const def = currentStepDef();
  if (!isScene() || !def || def.kind !== "lasso") return;
  current.lassoArmed = !current.lassoArmed;
  updateButtons();
}

function onDownload() {
  const now = new Date();
  const date = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  let data, name;
  if (isScene()) {
    data = { format_version: 1, mode: "scene", exported_at: toLocalISO(now), canvases: session.drawings };
    name = personCode() + (redoRun() ? "_scene_redo_" : "_scene_") + date + ".json";
  } else {
    data = { format_version: 1, mode: "main", exported_at: toLocalISO(now), drawings: session.drawings };
    name = session.person + "_main_r" + session.round + "_" + date + ".json";
  }
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function onStart() {
  const mode = $("mode-select").value === "scene" ? "scene" : "main";
  const person = $("person-select").value;
  const chosenDevice = $("device-select").value;
  const round = mode === "scene" ? 1 : parseInt($("round-select").value, 10);
  if (!codesFor(mode).includes(person)) return;
  if (mode === "main" && round === 2 && !round2Allowed()) return;   // should not happen: the option is disabled
  $("start-btn").disabled = true;          // no double tap while the saved session is loading

  // Ask for persistent storage (a user tap is needed in some browsers). The answer is not used.
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ignore */ }

  await storageReady;
  let saved = null;
  const test = mode === "scene" && person === SCENE_TEST_CODE;
  const redo = mode === "scene" ? SCENE_REDO[person] || null : null;
  if (db && !test && !redo) {               // a TEST or redo run never continues: it always starts again
    try { saved = await loadSession(sessionKey(person, round, mode)); } catch (e) { storageOk = false; updateStorageNotes(); }
  }

  session.mode = mode;
  session.person = person;
  session.round = round;
  if (saved) {                              // continue: the device pair and the order are the saved ones
    session.devicePair = saved.meta.devicePair;
    session.order = saved.meta.order;
    session.drawings = saved.drawings;
  } else {
    session.devicePair = chosenDevice;
    session.order = redo ? redo.items.slice() : test ? makeTestPlan() : mode === "scene" ? makeScenePlan() : shuffle(
      SYMBOLS.flatMap((s) => Array.from({ length: DRAWINGS_PER_SYMBOL }, () => s))
    );
    session.drawings = [];
  }
  warnedThisSession = false;
  penSeen = false;
  ignoredTouchRun = 0;
  touchWarningPending = false;
  hideDeviceModal();
  $("start-screen").classList.add("hidden");
  $("draw-screen").classList.remove("hidden");
  showLabel();
  if (session.drawings.length < sessionTotal()) {
    newDrawing();
  } else {                                  // this session is already finished: only Download is possible
    current = null;
    setPageStyle("blank");
    updateExample();
    updateButtons();
  }
  // Short guide before the first drawing of a new main round 1 session or a new scene session
  // (not when continuing).
  if (!saved && (mode === "scene" || round === 1)) openGuide();
}

// Warn before leaving while a save is not finished, or when saving on the device does not work.
window.addEventListener("beforeunload", (e) => {
  const notSaved = pendingSaves > 0 || (!storageOk && session.drawings.length > 0);
  if (notSaved) {
    e.preventDefault();
    e.returnValue = TEXT[lang].leave;
  }
});

$("lang-btn").addEventListener("click", () => {
  lang = lang === "vi" ? "en" : "vi";
  try { localStorage.setItem("lang", lang); } catch (e) { /* ignore */ }
  applyLanguage();
});
$("mode-select").addEventListener("change", onModeChange);
$("redo-step-btn").addEventListener("click", onRedoStep);
$("lasso-btn").addEventListener("click", onLasso);
$("person-select").addEventListener("change", refreshSelection);
$("round-select").addEventListener("change", refreshSelection);
$("device-select").addEventListener("change", updateStartButton);
$("start-btn").addEventListener("click", onStart);
$("next-btn").addEventListener("click", onNext);
$("undo-btn").addEventListener("click", onUndo);
$("download-btn").addEventListener("click", onDownload);
$("example-btn").addEventListener("click", onToggleExample);
$("guide-btn").addEventListener("click", openGuide);
$("guide-btn-start").addEventListener("click", openGuide);
$("guide-ok").addEventListener("click", closeGuide);

preloadExamples();
applyLanguage();
initStorage();
sendProgress();   // messages left over from an earlier visit
checkRound2();    // is round 2 open?
