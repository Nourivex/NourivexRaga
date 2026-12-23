// SPDX-License-Identifier: GPL-3.0-or-later
// Centralized i18n dictionary (en default, id, zh, plus da for legacy ?lang=da compatibility).
// Language choice persists in localStorage under 'cc_lang'; URL ?lang= takes precedence.

export const LANG_STORAGE_KEY = 'raga_lang';
export const LEGACY_LANG_STORAGE_KEY = 'cc_lang';
export const SUPPORTED_LANGS = ['en', 'id', 'zh', 'da'];
export const SWITCHER_LANGS = [
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'id', label: 'ID', name: 'Bahasa Indonesia' },
  { code: 'zh', label: 'ZH', name: '中文' },
];

export const I18N = {
  en: {
    appTitle: 'Nourivex Raga',
    appShortTitle: 'Raga',
    appTagline: '3D Character Studio',
    panelHide: 'Hide panel',
    panelShow: 'Controls',
    dockLeft: 'Move panel to left',
    dockRight: 'Move panel to right',
    langLabel: 'Language',
    resetSlider: 'Reset to default (double-click)',

    // Tabs
    tabBody: 'Body', tabFace: 'Face', tabStyle: 'Style',
    tabOutfit: 'Outfit', tabPose: 'Pose', tabExport: 'Export',

    // Camera bar
    camGroup: 'Camera', lightGroup: 'Lighting',
    camFront: 'Front', camSide: 'Side', camBack: 'Back',
    camFace: 'Face', camFace34: '3/4', camTorso: 'Torso', camLegs: 'Legs', camReset: 'Reset camera',

    // Studio HUD & Scene
    secScene: 'Scene & Lighting', lightLabel: 'Lighting',
    lightStudio: 'Studio', lightWarm: 'Warm', lightCool: 'Cool',
    showGrid: 'Grid', toggleUnderwear: 'Underwear',
    preparingChar: 'Preparing character…',
    undo: 'Undo', redo: 'Redo', resetDoneMsg: 'All settings reset.',
    exAdvanced: 'Advanced',
    secPosePresets: 'Quick Poses', secRigBones: 'Rig Adjustments', resetPose: 'Reset pose',
    secCharPresets: 'Character Presets',
    cpMale: 'Male Default', cpFemale: 'Female Default', cpAthletic: 'Athletic Male',
    cpSlim: 'Slim Female', cpHeavy: 'Heavy Build', cpElder: 'Elder',
    presetAPose: 'A-Pose', presetRelaxed: 'Relaxed', presetContra: 'Contrapposto',
    presetHero: 'Hero', presetWave: 'Wave', presetCrouch: 'Crouch',
    poseHeadYaw: 'Head turn', poseHeadPitch: 'Head nod', poseHeadTilt: 'Head tilt',
    poseSpineBend: 'Spine bend', poseSpineTwist: 'Spine twist',
    poseArmLUp: 'Left arm raise', poseArmLFwd: 'Left arm swing', poseElbowL: 'Left elbow',
    poseArmRUp: 'Right arm raise', poseArmRFwd: 'Right arm swing', poseElbowR: 'Right elbow',
    poseThighL: 'Left hip', poseKneeL: 'Left knee', poseThighR: 'Right hip', poseKneeR: 'Right knee',

    // Body & Chest
    sex: 'Sex', sexMale: 'Male', sexFemale: 'Female',
    secBody: 'Body', secBreast: 'Chest',
    breastSize: 'Size', breastFirmness: 'Firmness (lift)', breastHeight: 'Position (low / high)',
    breastSpacing: 'Spacing', breastProjection: 'Shape (round / pointed)', breastPhysics: 'Breast physics',
    age: 'Age (child / old)', height: 'Height', weight: 'Weight',
    muscle: 'Muscle', proportions: 'Proportions',

    // Face & Eyes
    secFace: 'Face', secEyes: 'Eyes',
    noseWidth: 'Nose width', noseLength: 'Nose length', noseHeight: 'Nose height', jawWidth: 'Jaw width',
    chin: 'Chin', cheekbones: 'Cheekbones', eyeSize: 'Eye size', eyeSpacing: 'Eye spacing', eyeTilt: 'Eye tilt',
    lips: 'Lips', mouthWidth: 'Mouth width', earSize: 'Ear size', forehead: 'Forehead height',
    blink: 'Blink', look: 'Gaze', lookOff: 'Straight ahead', lookCamera: 'Follow camera', lookMouse: 'Follow mouse',

    // Style & Hair
    secLooks: 'Skin & Eyes',
    secHair: 'Hair',
    skin: 'Skin colour', eyeColor: 'Eye colour',
    hair: 'Hair style', hairNone: 'Bald', hairColor: 'Hair colour', browColor: 'Eyebrow colour',
    matchHairColor: 'Match hair colour',
    hairCollide: 'Hair avoids shoulders',

    // Clothing
    secClothes: 'Clothes', clothNone: 'None', clothPrimary: 'Colour', clothSecondary: 'Detail',
    clothLoading: 'Loading clothes…', clothError: 'Could not load clothes',
    cloth: 'Cloth physics', wind: 'Wind',

    // Animation
    secAnim: 'Animation', anim: 'Clip', animNone: 'None',
    clip_idle: 'Idle', clip_walk: 'Walk', clip_run: 'Run',
    clip_idle_look: 'Idle: look around', clip_idle_breathe: 'Idle: deep breaths', clip_idle_fidget: 'Idle: fidget',
    clip_walk_back: 'Walk backward', clip_strafe_left: 'Strafe left', clip_strafe_right: 'Strafe right',
    clip_jump: 'Jump', clip_fall: 'Fall (airborne)', clip_land: 'Land',
    jumpNow: 'Jump!', idleVary: 'Idle variation',
    play: 'Play', pause: 'Pause', speed: 'Speed', animError: 'Animation disabled:',

    // Status & Reset
    reset: 'Reset all',
    loading: 'Loading model…', glbError: 'Could not load the model (base_body.glb).',
    hairError: 'Could not load the hair style', hairLoading: 'Loading hair…',
    noBody: 'The model contains no skinned mesh.', missingMorphs: 'Missing morphs:',

    // Export
    secExport: 'Export', exShape: 'Shape', exBaked: 'Baked (current sliders, small file)', exMorphs: 'With morph targets (shape keys)',
    exPose: 'Pose', exRest: 'Rest pose', exCurrent: 'Current animation frame',
    exAnim: 'Animations', exFps: 'Frames per second (animation)', exAnimNone: 'None', exAnimAll: 'All clips (fitted to this body)',
    exTex: 'Texture size', exTexOrig: 'Original', exClothing: 'Clothes', exHair: 'Hair', exEyes: 'Eyes', exTeeth: 'Teeth',
    exTongue: 'Tongue', exBrows: 'Eyebrows', exLashes: 'Eyelashes', exRemoveHidden: 'Remove skin hidden under clothes',
    exMerge: 'Merge into one mesh', exButton: 'Export glTF (.glb)',
    exNote: 'The skin SSS shader is not exported (plain PBR). Cloth and hair are not simulated; cloth data is included as extras.',
    exSaveJson: 'Save settings (JSON)', exLoadJson: 'Load settings…', exShare: 'Copy share link',
    exBusy: 'Exporting…', exDone: 'Exported', exError: 'Export failed:', exLoaded: 'Settings loaded',
    exLoadError: 'Could not load settings:', exCopied: 'Link copied', exLink: 'Share link',
    stPrepare: 'Preparing geometry…', stMaterials: 'Materials and colours…', stAnim: 'Animations…', stWrite: 'Writing glTF…', stPack: 'Packing…',
  },

  id: {
    appTitle: 'Nourivex Raga',
    appShortTitle: 'Raga',
    appTagline: '3D Character Studio',
    panelHide: 'Sembunyikan panel',
    panelShow: 'Kontrol',
    dockLeft: 'Pindah panel ke kiri',
    dockRight: 'Pindah panel ke kanan',
    langLabel: 'Bahasa',
    resetSlider: 'Reset ke default (klik ganda)',

    tabBody: 'Tubuh', tabFace: 'Wajah', tabStyle: 'Gaya',
    tabOutfit: 'Busana', tabPose: 'Pose', tabExport: 'Ekspor',

    camGroup: 'Kamera', lightGroup: 'Cahaya',
    camFront: 'Depan', camSide: 'Samping', camBack: 'Belakang',
    camFace: 'Wajah', camFace34: '3/4', camTorso: 'Torso', camLegs: 'Kaki', camReset: 'Reset kamera',

    secScene: 'Panggung & Cahaya', lightLabel: 'Pencahayaan',
    lightStudio: 'Studio', lightWarm: 'Hangat', lightCool: 'Sejuk',
    showGrid: 'Grid', toggleUnderwear: 'Pakaian dalam',
    preparingChar: 'Menyiapkan karakter…',
    undo: 'Urungkan', redo: 'Ulangi', resetDoneMsg: 'Semua pengaturan direset.',
    exAdvanced: 'Lanjutan',
    secPosePresets: 'Pose Cepat', secRigBones: 'Atur Tulang (Rig)', resetPose: 'Reset pose',
    secCharPresets: 'Preset Karakter',
    cpMale: 'Pria Default', cpFemale: 'Wanita Default', cpAthletic: 'Pria Atletis',
    cpSlim: 'Wanita Ramping', cpHeavy: 'Berisi', cpElder: 'Lansia',
    presetAPose: 'A-Pose', presetRelaxed: 'Santai', presetContra: 'Contrapposto',
    presetHero: 'Hero', presetWave: 'Melambai', presetCrouch: 'Jongkok',
    poseHeadYaw: 'Toleh kepala', poseHeadPitch: 'Angguk kepala', poseHeadTilt: 'Miring kepala',
    poseSpineBend: 'Tekuk punggung', poseSpineTwist: 'Putar punggung',
    poseArmLUp: 'Angkat lengan kiri', poseArmLFwd: 'Ayun lengan kiri', poseElbowL: 'Siku kiri',
    poseArmRUp: 'Angkat lengan kanan', poseArmRFwd: 'Ayun lengan kanan', poseElbowR: 'Siku kanan',
    poseThighL: 'Pinggul kiri', poseKneeL: 'Lutut kiri', poseThighR: 'Pinggul kanan', poseKneeR: 'Lutut kanan',

    sex: 'Jenis kelamin', sexMale: 'Pria', sexFemale: 'Wanita',
    secBody: 'Tubuh', secBreast: 'Dada',
    breastSize: 'Ukuran', breastFirmness: 'Kekencangan (angkat)', breastHeight: 'Posisi (rendah / tinggi)',
    breastSpacing: 'Jarak', breastProjection: 'Bentuk (bulat / lancip)', breastPhysics: 'Fisika dada',
    age: 'Usia (anak / tua)', height: 'Tinggi', weight: 'Berat',
    muscle: 'Otot', proportions: 'Proporsi',

    secFace: 'Wajah', secEyes: 'Mata',
    noseWidth: 'Lebar hidung', noseLength: 'Panjang hidung', noseHeight: 'Tinggi hidung', jawWidth: 'Lebar rahang',
    chin: 'Dagu', cheekbones: 'Tulang pipi', eyeSize: 'Ukuran mata', eyeSpacing: 'Jarak mata', eyeTilt: 'Kemiringan mata',
    lips: 'Bibir', mouthWidth: 'Lebar mulut', earSize: 'Ukuran telinga', forehead: 'Tinggi dahi',
    blink: 'Kedip', look: 'Arah pandang', lookOff: 'Lurus ke depan', lookCamera: 'Ikuti kamera', lookMouse: 'Ikuti kursor',

    secLooks: 'Kulit & Mata',
    secHair: 'Rambut',
    skin: 'Warna kulit', eyeColor: 'Warna mata',
    hair: 'Gaya rambut', hairNone: 'Botak', hairColor: 'Warna rambut', browColor: 'Warna alis',
    matchHairColor: 'Samakan dengan rambut',
    hairCollide: 'Rambut menghindari bahu',

    secClothes: 'Pakaian', clothNone: 'Tidak ada', clothPrimary: 'Warna utama', clothSecondary: 'Warna detail',
    clothLoading: 'Memuat pakaian…', clothError: 'Gagal memuat pakaian',
    cloth: 'Fisika kain', wind: 'Angin',

    secAnim: 'Animasi', anim: 'Klip', animNone: 'Tidak ada',
    clip_idle: 'Diam (Idle)', clip_walk: 'Jalan', clip_run: 'Lari',
    clip_idle_look: 'Diam: menoleh', clip_idle_breathe: 'Diam: napas dalam', clip_idle_fidget: 'Diam: gerak kecil',
    clip_walk_back: 'Jalan mundur', clip_strafe_left: 'Geser kiri', clip_strafe_right: 'Geser kanan',
    clip_jump: 'Lompat', clip_fall: 'Jatuh (di udara)', clip_land: 'Mendarat',
    jumpNow: 'Lompat!', idleVary: 'Variasi diam',
    play: 'Putar', pause: 'Jeda', speed: 'Kecepatan', animError: 'Animasi dinonaktifkan:',

    reset: 'Reset semua',
    loading: 'Memuat model…', glbError: 'Gagal memuat model (base_body.glb).',
    hairError: 'Gagal memuat gaya rambut', hairLoading: 'Memuat rambut…',
    noBody: 'Model tidak memiliki skinned mesh.', missingMorphs: 'Morph tidak ditemukan:',

    secExport: 'Ekspor', exShape: 'Bentuk', exBaked: 'Baked (slider saat ini, ukuran kecil)', exMorphs: 'Dengan morph targets (shape keys)',
    exPose: 'Pose', exRest: 'Pose netral (rest)', exCurrent: 'Frame animasi saat ini',
    exAnim: 'Animasi', exFps: 'Frame per detik (animasi)', exAnimNone: 'Tidak ada', exAnimAll: 'Semua klip (menyesuaikan tubuh)',
    exTex: 'Ukuran tekstur', exTexOrig: 'Asli', exClothing: 'Pakaian', exHair: 'Rambut', exEyes: 'Mata', exTeeth: 'Gigi',
    exTongue: 'Lidah', exBrows: 'Alis', exLashes: 'Bulu mata', exRemoveHidden: 'Hapus kulit tertutup pakaian',
    exMerge: 'Gabungkan jadi satu mesh', exButton: 'Ekspor glTF (.glb)',
    exNote: 'Shader SSS kulit tidak ikut diekspor (PBR standar). Kain dan rambut tidak disimulasikan; data kain disimpan sebagai extras.',
    exSaveJson: 'Simpan pengaturan (JSON)', exLoadJson: 'Muat pengaturan…', exShare: 'Salin tautan berbagi',
    exBusy: 'Mengekspor…', exDone: 'Berhasil diekspor', exError: 'Ekspor gagal:', exLoaded: 'Pengaturan dimuat',
    exLoadError: 'Gagal memuat pengaturan:', exCopied: 'Tautan disalin', exLink: 'Tautan berbagi',
    stPrepare: 'Menyiapkan geometri…', stMaterials: 'Material dan warna…', stAnim: 'Animasi…', stWrite: 'Menulis glTF…', stPack: 'Mengemas…',
  },

  zh: {
    appTitle: 'Nourivex Raga',
    appShortTitle: 'Raga',
    appTagline: '3D Character Studio',
    panelHide: '隐藏面板',
    panelShow: '控制面板',
    dockLeft: '将面板移至左侧',
    dockRight: '将面板移至右侧',
    langLabel: '语言',
    resetSlider: '重置为默认值（双击）',

    tabBody: '身体', tabFace: '面部', tabStyle: '外观',
    tabOutfit: '服装', tabPose: '动作', tabExport: '导出',

    camGroup: '视角', lightGroup: '灯光',
    camFront: '正面', camSide: '侧面', camBack: '背面',
    camFace: '脸部', camFace34: '3/4', camTorso: '上半身', camLegs: '腿部', camReset: '重置视角',

    secScene: '场景与灯光', lightLabel: '灯光预设',
    lightStudio: '影棚', lightWarm: '暖光', lightCool: '冷光',
    showGrid: '网格', toggleUnderwear: '内衣',
    preparingChar: '正在准备角色…',
    undo: '撤销', redo: '重做', resetDoneMsg: '已重置所有设置。',
    exAdvanced: '高级选项',
    secPosePresets: '快速姿态', secRigBones: '骨骼微调 (Rig)', resetPose: '重置姿态',
    secCharPresets: '角色预设',
    cpMale: '默认男性', cpFemale: '默认女性', cpAthletic: '健美男性',
    cpSlim: '纤细女性', cpHeavy: '丰满体型', cpElder: '长者',
    presetAPose: 'A字姿态', presetRelaxed: '放松', presetContra: '对立平衡',
    presetHero: '挺拔', presetWave: '挥手', presetCrouch: '蹲姿',
    poseHeadYaw: '头部转动', poseHeadPitch: '头部俯仰', poseHeadTilt: '头部倾斜',
    poseSpineBend: '脊椎弯曲', poseSpineTwist: '脊椎扭转',
    poseArmLUp: '左臂抬起', poseArmLFwd: '左臂前后', poseElbowL: '左肘弯曲',
    poseArmRUp: '右臂抬起', poseArmRFwd: '右臂前后', poseElbowR: '右肘弯曲',
    poseThighL: '左胯', poseKneeL: '左膝', poseThighR: '右胯', poseKneeR: '右膝',

    sex: '性别', sexMale: '男性', sexFemale: '女性',
    secBody: '身体', secBreast: '胸部',
    breastSize: '大小', breastFirmness: '紧致度（上提）', breastHeight: '位置（低 / 高）',
    breastSpacing: '间距', breastProjection: '形状（圆润 / 尖挺）', breastPhysics: '胸部物理',
    age: '年龄（幼年 / 老年）', height: '身高', weight: '体重',
    muscle: '肌肉', proportions: '身体比例',

    secFace: '面部', secEyes: '眼睛',
    noseWidth: '鼻翼宽度', noseLength: '鼻子长度', noseHeight: '鼻梁高度', jawWidth: '下颌宽度',
    chin: '下巴', cheekbones: '颧骨', eyeSize: '眼睛大小', eyeSpacing: '眼距', eyeTilt: '眼角倾斜',
    lips: '嘴唇', mouthWidth: '嘴宽', earSize: '耳朵大小', forehead: '额头高度',
    blink: '眨眼', look: '视线', lookOff: '直视前方', lookCamera: '跟随镜头', lookMouse: '跟随鼠标',

    secLooks: '肤色与瞳色',
    secHair: '发型',
    skin: '肤色', eyeColor: '瞳色',
    hair: '发型', hairNone: '光头', hairColor: '发色', browColor: '眉色',
    matchHairColor: '跟随发色',
    hairCollide: '头发避开肩膀',

    secClothes: '服装', clothNone: '无', clothPrimary: '主色', clothSecondary: '细节色',
    clothLoading: '正在加载服装…', clothError: '无法加载服装',
    cloth: '布料物理', wind: '风力',

    secAnim: '动画', anim: '动作片段', animNone: '无',
    clip_idle: '待机', clip_walk: '行走', clip_run: '奔跑',
    clip_idle_look: '待机：环顾四周', clip_idle_breathe: '待机：深呼吸', clip_idle_fidget: '待机：小动作',
    clip_walk_back: '后退行走', clip_strafe_left: '向左平移', clip_strafe_right: '向右平移',
    clip_jump: '跳跃', clip_fall: '下落（空中）', clip_land: '落地',
    jumpNow: '跳跃！', idleVary: '待机变化',
    play: '播放', pause: '暂停', speed: '速度', animError: '动画已禁用：',

    reset: '全部重置',
    loading: '正在加载模型…', glbError: '无法加载模型 (base_body.glb)。',
    hairError: '无法加载发型', hairLoading: '正在加载发型…',
    noBody: '模型不包含蒙皮网格。', missingMorphs: '缺少变形目标：',

    secExport: '导出', exShape: '模型形态', exBaked: '烘焙（当前滑块，文件较小）', exMorphs: '保留变形目标 (shape keys)',
    exPose: '姿态', exRest: '默认静止姿态', exCurrent: '当前动画帧',
    exAnim: '动画', exFps: '帧率（动画）', exAnimNone: '无', exAnimAll: '全部动画（适配当前体型）',
    exTex: '贴图尺寸', exTexOrig: '原始尺寸', exClothing: '服装', exHair: '头发', exEyes: '眼睛', exTeeth: '牙齿',
    exTongue: '舌头', exBrows: '眉毛', exLashes: '睫毛', exRemoveHidden: '移除服装遮挡的皮肤',
    exMerge: '合并为单个网格', exButton: '导出 glTF (.glb)',
    exNote: '皮肤 SSS 着色器不会被导出（转为标准 PBR）。布料和头发不会烘焙模拟；布料数据作为 extras 写入。',
    exSaveJson: '保存配置 (JSON)', exLoadJson: '加载配置…', exShare: '复制分享链接',
    exBusy: '正在导出…', exDone: '导出成功', exError: '导出失败：', exLoaded: '配置已加载',
    exLoadError: '无法加载配置：', exCopied: '链接已复制', exLink: '分享链接',
    stPrepare: '准备几何体…', stMaterials: '材质与颜色…', stAnim: '动画…', stWrite: '写入 glTF…', stPack: '打包中…',
  },

  da: {
    appTitle: 'Nourivex Raga',
    appShortTitle: 'Raga',
    appTagline: '3D Character Studio',
    panelHide: 'Skjul panel',
    panelShow: 'Kontrol',
    dockLeft: 'Flyt panel til venstre',
    dockRight: 'Flyt panel til højre',
    langLabel: 'Sprog',
    resetSlider: 'Nulstil (dobbeltklik)',

    tabBody: 'Krop', tabFace: 'Ansigt', tabStyle: 'Stil',
    tabOutfit: 'Tøj', tabPose: 'Positur', tabExport: 'Eksport',

    camGroup: 'Kamera', lightGroup: 'Lys',
    camFront: 'Forfra', camSide: 'Side', camBack: 'Bagfra',
    camFace: 'Ansigt', camFace34: '3/4', camTorso: 'Overkrop', camLegs: 'Ben', camReset: 'Nulstil kamera',

    secScene: 'Scene og lys', lightLabel: 'Belysning',
    lightStudio: 'Studie', lightWarm: 'Varm', lightCool: 'Kølig',
    showGrid: 'Gitter', toggleUnderwear: 'Undertøj',
    preparingChar: 'Klargør karakter…',
    undo: 'Fortryd', redo: 'Gendan', resetDoneMsg: 'Alle indstillinger nulstillet.',
    exAdvanced: 'Avanceret',
    secPosePresets: 'Hurtige positurer', secRigBones: 'Rig-justering', resetPose: 'Nulstil positur',
    secCharPresets: 'Karakterforudindstillinger',
    cpMale: 'Mand standard', cpFemale: 'Kvinde standard', cpAthletic: 'Atletisk mand',
    cpSlim: 'Slank kvinde', cpHeavy: 'Kraftig', cpElder: 'Ældre',
    presetAPose: 'A-Positur', presetRelaxed: 'Afslappet', presetContra: 'Contrapposto',
    presetHero: 'Helt', presetWave: 'Vink', presetCrouch: 'Hug',
    poseHeadYaw: 'Hoveddrej', poseHeadPitch: 'Hovednik', poseHeadTilt: 'Hovedvip',
    poseSpineBend: 'Rygbøjning', poseSpineTwist: 'Rygdrej',
    poseArmLUp: 'Venstre arm op', poseArmLFwd: 'Venstre arm frem', poseElbowL: 'Venstre albue',
    poseArmRUp: 'Højre arm op', poseArmRFwd: 'Højre arm frem', poseElbowR: 'Højre albue',
    poseThighL: 'Venstre hofte', poseKneeL: 'Venstre knæ', poseThighR: 'Højre hofte', poseKneeR: 'Højre knæ',

    sex: 'Køn', sexMale: 'Mand', sexFemale: 'Kvinde',
    secBody: 'Krop', secBreast: 'Bryster',
    breastSize: 'Størrelse', breastFirmness: 'Fasthed (løft)', breastHeight: 'Placering (lav / høj)',
    breastSpacing: 'Afstand', breastProjection: 'Form (rund / spids)', breastPhysics: 'Brystfysik',
    age: 'Alder (barn / gammel)', height: 'Højde', weight: 'Vægt',
    muscle: 'Muskler', proportions: 'Proportioner',

    secFace: 'Ansigt', secEyes: 'Øjne',
    noseWidth: 'Næsebredde', noseLength: 'Næselængde', noseHeight: 'Næsehøjde', jawWidth: 'Kæbebredde',
    chin: 'Hage', cheekbones: 'Kindben', eyeSize: 'Øjenstørrelse', eyeSpacing: 'Øjenafstand', eyeTilt: 'Øjenhældning',
    lips: 'Læber', mouthWidth: 'Mundbredde', earSize: 'Ørestørrelse', forehead: 'Pandehøjde',
    blink: 'Blink', look: 'Blik', lookOff: 'Lige frem', lookCamera: 'Følg kameraet', lookMouse: 'Følg musen',

    secLooks: 'Hud og øjne',
    secHair: 'Hår',
    skin: 'Hudfarve', eyeColor: 'Øjenfarve',
    hair: 'Frisure', hairNone: 'Skaldet', hairColor: 'Hårfarve', browColor: 'Øjenbrynsfarve',
    matchHairColor: 'Følg hårfarve',
    hairCollide: 'Hår undgår skuldrene',

    secClothes: 'Tøj', clothNone: 'Intet', clothPrimary: 'Farve', clothSecondary: 'Detalje',
    clothLoading: 'Indlæser tøj…', clothError: 'Kunne ikke indlæse tøjet',
    cloth: 'Stoffysik', wind: 'Vind',

    secAnim: 'Animation', anim: 'Animation', animNone: 'Ingen',
    clip_idle: 'Hvile', clip_walk: 'Gang', clip_run: 'Løb',
    clip_idle_look: 'Hvile: kigger rundt', clip_idle_breathe: 'Hvile: dybe vejrtrækninger', clip_idle_fidget: 'Hvile: små bevægelser',
    clip_walk_back: 'Gang baglæns', clip_strafe_left: 'Sidelæns til venstre', clip_strafe_right: 'Sidelæns til højre',
    clip_jump: 'Hop', clip_fall: 'Fald (i luften)', clip_land: 'Landing',
    jumpNow: 'Hop!', idleVary: 'Variation i hvile',
    play: 'Afspil', pause: 'Pause', speed: 'Hastighed', animError: 'Animation slået fra:',

    reset: 'Nulstil',
    loading: 'Indlæser model…', glbError: 'Kunne ikke indlæse modellen (base_body.glb).',
    hairError: 'Kunne ikke indlæse frisuren', hairLoading: 'Indlæser frisure…',
    noBody: 'Modellen indeholder ingen skinned mesh.', missingMorphs: 'Manglende morphs:',

    secExport: 'Eksport', exShape: 'Form', exBaked: 'Bagt (aktuelle skydere, lille fil)', exMorphs: 'Med morph targets (shape keys)',
    exPose: 'Positur', exRest: 'Hvilestilling', exCurrent: 'Aktuelt animationsbillede',
    exAnim: 'Animationer', exFps: 'Billeder pr. sekund (animation)', exAnimNone: 'Ingen', exAnimAll: 'Alle klip (tilpasset kroppen)',
    exTex: 'Teksturstørrelse', exTexOrig: 'Original', exClothing: 'Tøj', exHair: 'Hår', exEyes: 'Øjne', exTeeth: 'Tænder',
    exTongue: 'Tunge', exBrows: 'Øjenbryn', exLashes: 'Øjenvipper', exRemoveHidden: 'Fjern skjult hud under tøj',
    exMerge: 'Saml i ét mesh', exButton: 'Eksporter glTF (.glb)',
    exNote: 'Hudens SSS-shader eksporteres ikke (almindelig PBR). Stof og hår simuleres ikke; stofdata følger med som extras.',
    exSaveJson: 'Gem indstillinger (JSON)', exLoadJson: 'Indlæs indstillinger…', exShare: 'Kopiér delingslink',
    exBusy: 'Eksporterer…', exDone: 'Eksporteret', exError: 'Eksport fejlede:', exLoaded: 'Indstillinger indlæst',
    exLoadError: 'Kunne ikke indlæse indstillinger:', exCopied: 'Link kopieret', exLink: 'Delingslink',
    stPrepare: 'Forbereder geometri…', stMaterials: 'Materialer og farver…', stAnim: 'Animationer…', stWrite: 'Skriver glTF…', stPack: 'Pakker…',
  },
};

// Studio tools and agent (MCP) settings (web/studio_plus.js)
Object.assign(I18N.en, {
  settings: 'Settings', close: 'Close', search: 'Search controls…  ( / )', searchEmpty: 'No matching control',
  randomize: 'Randomize', snapshotBtn: 'Photo', saveChar: 'Save character', secSaved: 'Saved characters', savedEmpty: 'Nothing saved yet',
  load: 'Load', remove: 'Delete', saveFailed: 'Could not save (browser storage is full)', savedOk: 'Character saved', loadFailed: 'Could not load the character',
  setAgent: 'Agent (MCP)', setView: 'Display', panelWidth: 'Panel width', uiScale: 'Interface size', shortcuts: 'Shortcuts: 1-6 tabs, / search, R randomize, S settings',
  mcpAllow: 'Allow agents to control this window', mcpOn: 'Connected, waiting for agent commands', mcpOff: 'Disconnected', mcpWait: 'Connecting…',
  mcpReplaced: 'Another Raga window took over', mcpNoServer: 'Run "npm run studio" and open the address it prints to use MCP.',
  mcpHttp: 'MCP over HTTP (recommended)', mcpStdio: 'MCP over stdio', copy: 'Copy', copied: 'Copied', mcpRecent: 'Recent agent actions', mcpNone: 'None yet',
  mcpSecret: 'The command contains a secret token. Keep it private.',
});
Object.assign(I18N.id, {
  settings: 'Atur', close: 'Tutup', search: 'Cari kontrol…  ( / )', searchEmpty: 'Tidak ada kontrol yang cocok',
  randomize: 'Acak', snapshotBtn: 'Foto', saveChar: 'Simpan karakter', secSaved: 'Karakter tersimpan', savedEmpty: 'Belum ada yang disimpan',
  load: 'Muat', remove: 'Hapus', saveFailed: 'Gagal menyimpan (penyimpanan browser penuh)', savedOk: 'Karakter disimpan', loadFailed: 'Gagal memuat karakter',
  setAgent: 'Agen (MCP)', setView: 'Tampilan', panelWidth: 'Lebar panel', uiScale: 'Ukuran antarmuka', shortcuts: 'Pintasan: 1-6 tab, / cari, R acak, S pengaturan',
  mcpAllow: 'Izinkan agen mengontrol jendela ini', mcpOn: 'Tersambung, menunggu perintah agen', mcpOff: 'Terputus', mcpWait: 'Menyambungkan…',
  mcpReplaced: 'Diambil alih jendela Raga lain', mcpNoServer: 'Jalankan "npm run studio" lalu buka alamat yang tampil untuk memakai MCP.',
  mcpHttp: 'MCP lewat HTTP (disarankan)', mcpStdio: 'MCP lewat stdio', copy: 'Salin', copied: 'Tersalin', mcpRecent: 'Aksi agen terakhir', mcpNone: 'Belum ada',
  mcpSecret: 'Perintah ini berisi token rahasia. Jangan dibagikan.',
});
Object.assign(I18N.zh, {
  settings: '设置', close: '关闭', search: '搜索控件…  ( / )', searchEmpty: '没有匹配的控件',
  randomize: '随机', snapshotBtn: '拍照', saveChar: '保存角色', secSaved: '已保存的角色', savedEmpty: '尚未保存',
  load: '载入', remove: '删除', saveFailed: '保存失败（浏览器存储已满）', savedOk: '角色已保存', loadFailed: '无法载入角色',
  setAgent: '智能体 (MCP)', setView: '显示', panelWidth: '面板宽度', uiScale: '界面大小', shortcuts: '快捷键：1-6 标签页，/ 搜索，R 随机，S 设置',
  mcpAllow: '允许智能体控制此窗口', mcpOn: '已连接，等待指令', mcpOff: '已断开', mcpWait: '连接中…',
  mcpReplaced: '已被另一个 Raga 窗口接管', mcpNoServer: '运行 "npm run studio" 并打开显示的地址即可使用 MCP。',
  mcpHttp: 'HTTP 方式（推荐）', mcpStdio: 'stdio 方式', copy: '复制', copied: '已复制', mcpRecent: '最近的智能体操作', mcpNone: '暂无',
  mcpSecret: '该命令包含密钥，请勿分享。',
});

// Text-to-Motion (Kimodo Qwen, web/kimodo_motion.js)
Object.assign(I18N.en, {
  secKimodo: 'Text-to-Motion (Kimodo Qwen)',
  kmPromptLabel: 'Motion prompt',
  kmPromptPlaceholder: 'e.g. A person waves hello and smiles warmly.',
  kmQuant: 'Precision',
  kmFrames: 'Frames (30 fps)',
  kmGenerate: 'Generate',
  kmGenerating: 'Generating…',
  kmLoadGlb: 'Load GLB',
  kmStop: 'Stop',
  kmLoop: 'Loop',
  kmApiLabel: 'API URL',
  kmCheckApi: 'Check API',
  kmApiOnline: 'API online',
  kmApiOffline: 'Optional backend not running',
  kmCliFallback: 'Optional setup (run in repo root)',
  kmModelsMissing: 'Model weights (~1.27 GB) not downloaded yet. First Generate downloads them.',
  kmModelsReady: 'Model ready',
  kmCopyCli: 'Copy command',
  kmNeedPrompt: 'Enter a motion prompt first.',
  kmClipLoaded: 'Loaded clip:',
  kmNpzReady: 'NPZ generated. Bake onto exported GLB with:',
  kmStopUndo: 'Custom motion cleared.',
  kmNoAnimInGlb: 'No animation clips found in this GLB.',
});
Object.assign(I18N.id, {
  secKimodo: 'Text-to-Motion (Kimodo Qwen)',
  kmPromptLabel: 'Prompt gerakan',
  kmPromptPlaceholder: 'cth. A person waves hello and smiles warmly.',
  kmQuant: 'Presisi',
  kmFrames: 'Frame (30 fps)',
  kmGenerate: 'Buat Gerakan',
  kmGenerating: 'Membuat…',
  kmLoadGlb: 'Muat GLB',
  kmStop: 'Hentikan',
  kmLoop: 'Ulang',
  kmApiLabel: 'URL API',
  kmCheckApi: 'Cek API',
  kmApiOnline: 'API aktif',
  kmApiOffline: 'Backend opsional belum berjalan',
  kmCliFallback: 'Setup opsional (jalankan di root repo)',
  kmModelsMissing: 'Bobot model (~1.27 GB) belum diunduh. Unduhan opsional dimulai saat klik Buat Gerakan.',
  kmModelsReady: 'Model siap',
  kmCopyCli: 'Salin perintah',
  kmNeedPrompt: 'Masukkan prompt gerakan terlebih dahulu.',
  kmClipLoaded: 'Klip dimuat:',
  kmNpzReady: 'NPZ dibuat. Bake ke GLB ekspor dengan:',
  kmStopUndo: 'Gerakan kustom dihentikan.',
  kmNoAnimInGlb: 'Tidak ada klip animasi di file GLB ini.',
});
Object.assign(I18N.zh, {
  secKimodo: '文本生成动作 (Kimodo Qwen)',
  kmPromptLabel: '动作提示词',
  kmPromptPlaceholder: '例如：A person waves hello and smiles warmly.',
  kmQuant: '精度',
  kmFrames: '帧数 (30 fps)',
  kmGenerate: '生成动作',
  kmGenerating: '生成中…',
  kmLoadGlb: '载入 GLB',
  kmStop: '停止',
  kmLoop: '循环',
  kmApiLabel: 'API 地址',
  kmCheckApi: '检查 API',
  kmApiOnline: 'API 在线',
  kmApiOffline: '可选后端未启动',
  kmCliFallback: '可选安装（在仓库根目录运行）',
  kmModelsMissing: '模型权重（约 1.27 GB）尚未下载，首次生成时将自动下载。',
  kmModelsReady: '模型已就绪',
  kmCopyCli: '复制命令',
  kmNeedPrompt: '请先输入动作提示词。',
  kmClipLoaded: '已载入动作：',
  kmNpzReady: 'NPZ 已生成。使用以下命令烘焙到导出的 GLB：',
  kmStopUndo: '已清除自定义动作。',
  kmNoAnimInGlb: '该 GLB 文件中没有动画片段。',
});
Object.assign(I18N.da, {
  secKimodo: 'Tekst-til-bevægelse (Kimodo Qwen)',
  kmPromptLabel: 'Bevægelsesprompt',
  kmPromptPlaceholder: 'f.eks. A person waves hello and smiles warmly.',
  kmQuant: 'Præcision',
  kmFrames: 'Billeder (30 fps)',
  kmGenerate: 'Generer',
  kmGenerating: 'Genererer…',
  kmLoadGlb: 'Indlæs GLB',
  kmStop: 'Stop',
  kmLoop: 'Gentag',
  kmApiLabel: 'API URL',
  kmCheckApi: 'Tjek API',
  kmApiOnline: 'API online',
  kmApiOffline: 'Valgfri backend kører ikke',
  kmCliFallback: 'Valgfri opsætning (kør i repo-roden)',
  kmModelsMissing: 'Modelvægte (~1.27 GB) ikke downloadet endnu. Første generering downloader dem.',
  kmModelsReady: 'Model klar',
  kmCopyCli: 'Kopiér kommando',
  kmNeedPrompt: 'Indtast først en bevægelsesprompt.',
  kmClipLoaded: 'Klip indlæst:',
  kmNpzReady: 'NPZ genereret. Bag på eksporteret GLB med:',
  kmStopUndo: 'Brugerdefineret bevægelse ryddet.',
  kmNoAnimInGlb: 'Ingen animationsklip fundet i denne GLB-fil.',
});

export const HAIR_LABELS = {
  short02: { en: 'Short', id: 'Pendek', zh: '短发', da: 'Kort' },
  bob02: { en: 'Bob', id: 'Bob', zh: '波波头', da: 'Page' },
  long01: { en: 'Long', id: 'Panjang', zh: '长发', da: 'Langt' },
  ponytail01: { en: 'Ponytail', id: 'Kuncir kuda', zh: '马尾辫', da: 'Hestehale' },
  braid01: { en: 'Braid', id: 'Kepang', zh: '麻花辫', da: 'Fletning' },
  short04: { en: 'Short, sleek', id: 'Pendek rapi', zh: '利落短发', da: 'Kort, glat' },
  bob01: { en: 'Bob, long', id: 'Bob panjang', zh: '中长波波头', da: 'Page, lang' },
  afro01: { en: 'Afro', id: 'Afro', zh: '爆炸头', da: 'Afro' },
};

export const SLOT_LABELS = {
  underwear: { en: 'Underwear', id: 'Pakaian dalam', zh: '内裤/底裤', da: 'Undertøj' },
  bra: { en: 'Bra', id: 'Bra', zh: '文胸', da: 'Bh' },
  top: { en: 'Top', id: 'Atasan', zh: '上衣', da: 'Overdel' },
  bottom: { en: 'Bottom', id: 'Bawahan', zh: '下装', da: 'Underdel' },
  shoes: { en: 'Shoes', id: 'Sepatu', zh: '鞋子', da: 'Sko' },
  outerwear: { en: 'Outerwear', id: 'Luaran', zh: '外套', da: 'Overtøj' },
};

export const ITEM_LABELS = {
  briefs: { en: 'Briefs', id: 'Celana dalam pria', zh: '三角内裤', da: 'Underbukser' },
  panties: { en: 'Panties', id: 'Celana dalam wanita', zh: '女士内裤', da: 'Trusser' },
  bra: { en: 'Bra', id: 'Bra', zh: '文胸', da: 'Bh' },
  dress: { en: 'Dress', id: 'Gaun', zh: '连衣裙', da: 'Kjole' },
  shirt: { en: 'Long-sleeve shirt', id: 'Kemeja lengan panjang', zh: '长袖衬衫', da: 'Langærmet skjorte' },
  tshirt: { en: 'T-shirt', id: 'Kaos', zh: 'T恤', da: 'T-shirt' },
  bra_plunge_smooth: { en: 'Smooth Plunge Bra', id: 'Bra Plunge Polos', zh: '光面深V文胸', da: 'Glat plunge-bh' },
  bra_ribbed_full: { en: 'Ribbed Full-Coverage Bra', id: 'Bra Full-Coverage Rib', zh: '罗纹全罩杯文胸', da: 'Rib-bh med fuld dækning' },
  panty_ribbed_full: { en: 'Ribbed Hipster Panty', id: 'Celana Dalam Rib Renda', zh: '罗纹蕾丝低腰内裤', da: 'Rib-trusser med blonde' },
  panty_smooth_low: { en: 'Smooth Low-Rise Bikini', id: 'Bikini Low-Rise Polos', zh: '光面低腰比基尼内裤', da: 'Glat lav trusse' },
  tshirt_raga: { en: 'Raga Tee', id: 'Kaos Raga', zh: 'Raga T恤', da: 'Raga T-shirt' },
  tshirt_plain: { en: 'Plain T-shirt', id: 'Kaos Polos', zh: '纯色T恤', da: 'Ensfarvet T-shirt' },
  hoodie: { en: 'Hoodie', id: 'Hoodie', zh: '连帽卫衣', da: 'Hættetrøje' },
  jeans: { en: 'Jeans', id: 'Jeans', zh: '牛仔裤', da: 'Jeans' },
  shorts: { en: 'Shorts', id: 'Celana pendek', zh: '短裤', da: 'Shorts' },
  skirt: { en: 'Skirt', id: 'Rok', zh: '短裙', da: 'Nederdel' },
  boots: { en: 'Boots', id: 'Sepatu bot', zh: '短靴', da: 'Støvler' },
  shoes: { en: 'Shoes', id: 'Sepatu', zh: '鞋子', da: 'Sko' },
  jacket: { en: 'Jacket', id: 'Jaket', zh: '夹克', da: 'Jakke' },
  trenchcoat: { en: 'Trench coat', id: 'Mantel trench', zh: '风衣', da: 'Trenchcoat' },
};

export function normalizeLang(code) {
  return SUPPORTED_LANGS.includes(code) ? code : null;
}

export function getInitialLang(searchParams) {
  const fromUrl = normalizeLang(searchParams?.get?.('lang'));
  if (fromUrl) return fromUrl;
  try {
    const saved = normalizeLang(localStorage.getItem(LANG_STORAGE_KEY));
    if (saved) return saved;
    const legacy = normalizeLang(localStorage.getItem(LEGACY_LANG_STORAGE_KEY));
    if (legacy) {
      // Migrate old key to new key while preserving the legacy entry
      localStorage.setItem(LANG_STORAGE_KEY, legacy);
      return legacy;
    }
  } catch {}
  return 'en';
}

export function saveLang(code) {
  const valid = normalizeLang(code);
  if (!valid) return;
  try { localStorage.setItem(LANG_STORAGE_KEY, valid); } catch {}
}

export function translate(lang, key) {
  return I18N[lang]?.[key] ?? I18N.en[key] ?? key;
}

export function getHairLabel(style, lang) {
  return HAIR_LABELS[style.id]?.[lang] ?? style.label?.[lang] ?? style.label?.en ?? style.id;
}

export function getSlotLabel(slot, catalogSlotLabels, lang) {
  return SLOT_LABELS[slot]?.[lang] ?? catalogSlotLabels?.[slot]?.[lang] ?? catalogSlotLabels?.[slot]?.en ?? slot;
}

export function getItemLabel(item, lang) {
  return ITEM_LABELS[item.id]?.[lang] ?? item.label?.[lang] ?? item.label?.en ?? item.id;
}
