/* 修仙境界配色 */
export const RANK_COLOR = { 凡: '#9aa0a6', 炼气: '#7ee0a3', 筑基: '#5aa7ff', 金丹: '#c9a7ff', 元婴: '#f0c75e', 未知: '#ff6b6b' };

/* 角色档案（含骨骼立绘配色） */
export const CHARACTERS = {
  linYi: {
    name: '林逸', char: '逸', color: '#5aa7ff', role: '主角',
    job: '都市修仙者 · 杀手（预备学生）', level: '炼气期 · 九层（大圆满）', rankColor: '炼气',
    faction: '林老头门下 · 独行', weapon: '一双铁拳（兵刃：无）',
    skin: '#f2c79e', hair: '#2f2f2f', shirt: '#f2ecdf', pants: '#c9a86a',
    stats: { 武力: 92, 医术: 88, 学识: 90, 身法: 94, 灵根: 85 },
    skills: ['御气诀·炉火纯青', '瞬步·残影', '妙手医经·正宗', '鹰眼·入微', '易容术'],
    story: '三岁被林老头从垃圾堆里捡回，十五载苦修，功夫与学识俱臻上乘——放古代，那是文武双全的双榜状元。',
    status: '内息刻意压制中，返璞归真。',
    secret: '贴身佩着一块神秘玉佩，触之温热，似有未解之谜……',
    battleData: { hp: 100, atk: [12, 18] }
  },
  linOld: {
    name: '林老头', char: '老', color: '#d4a35f', role: '亦师亦父',
    job: '隐世高人 · 任务掮客', level: '？？？ 深不可测', rankColor: '未知',
    faction: '山村 · 村头王寡妇小吃部的常客', weapon: '一副干瘦身板（足矣）',
    skin: '#d9a878', hair: '#cfcfcf', shirt: '#6b5537', pants: '#4a3b28',
    stats: { 武力: 99, 医术: 95, 学识: 93, 身法: 90, 灵根: 95 },
    skills: ['不可观测的修为', '御气诀·超越圆满', '铁算盘·克扣酬劳', '茴香豆神功'],
    story: '收养林逸十五年，供吃供喝供读书，专挑九死一生的极品任务接单。每次陪林逸练功都“留一手”——可林逸每升一个档次，他也悄悄升一个档次。',
    status: '盘腿坐在炕上，磕着茴香豆，眼皮都不抬。',
    secret: '这次的大任务，真有那么简单么？嘴角那一丝奸笑……'
  },
  mazi: {
    name: '麻子脸', char: '麻', color: '#c07b6b', role: '路人 · 骗子（甲方）',
    job: '职业骗子（抛饵位）', level: '凡人 · 骗术入门', rankColor: '凡',
    faction: '火车三骗组', weapon: '一罐可乐 + 一个拉环',
    skin: '#eebd8f', hair: '#3a3a3a', shirt: '#8a6a4a', pants: '#4a4a52',
    stats: { 武力: 30, 骗术: 45, 胆量: 35, 演技: 60, 嗓门: 55 },
    skills: ['中奖神棍戏·入门', '哭穷大法', '见风使舵'],
    story: '火车上扮演“倒霉的失主”，负责抛出那个“价值十万”的拉环。',
    status: '与小平头、眼镜男同伙，装作互不相识。'
  },
  pingtou: {
    name: '小平头', char: '平', color: '#7f8fa6', role: '路人 · 骗子（乙方）',
    job: '职业骗子（捡漏位）', level: '凡人 · 骗术入门', rankColor: '凡',
    faction: '火车三骗组', weapon: '一张利嘴',
    skin: '#eebd8f', hair: '#202020', shirt: '#5a7a8a', pants: '#3a3a44',
    stats: { 武力: 38, 骗术: 48, 胆量: 42, 演技: 58, 嗓门: 62 },
    skills: ['中奖神棍戏·入门', '凶神恶煞', '颠倒黑白'],
    story: '扮演“捡到拉环的幸运儿”，负责制造矛盾、逼真演出。',
    status: '把拉环死死攥在手心，寸步不让。'
  },
  yanjing: {
    name: '眼镜男', char: '镜', color: '#8b9dc3', role: '路人 · 骗子（托儿）',
    job: '职业骗子 · 团伙首脑', level: '凡人 · 骗术精通', rankColor: '凡',
    faction: '火车三骗组（幕后主使）', weapon: '一副眼镜 + 一肚子坏水',
    skin: '#f0cdad', hair: '#2a2a2a', shirt: '#4a6a8a', pants: '#3a3a4a', glasses: true,
    stats: { 武力: 25, 骗术: 78, 胆量: 40, 演技: 82, 口才: 85 },
    skills: ['中奖神棍戏·精通', '大学教授扮演术', '六万换八万的账目魔术'],
    story: '自称大学老师，负责“评理”和“出主意”，实为团伙大脑。目标：找个冤大头掏钱买下假拉环。',
    status: '镜片后的眼睛滴溜溜转，锁定了穿得最土的那位。'
  },
  heimamba: {
    name: '黑曼巴', char: '蟒', color: '#3f2d1e', role: '敌方 · 精英',
    job: '北非佣兵 · 贴身护卫', level: '炼气期 · 三层', rankColor: '炼气',
    faction: '北非佣兵团', weapon: '战术匕首 · 制式步枪',
    skin: '#8a6a4a', hair: '#1a1a1a', shirt: '#3d3d30', pants: '#2a2a22', bandana: true,
    stats: { 武力: 70, 枪法: 75, 警觉: 65, 耐力: 60, 煞气: 80 },
    skills: ['匕首突刺', '暗夜扑杀', '枪械速射'],
    story: '任务目标身边的最后一道防线，自诩“北非没有我杀不了的人”。',
    status: '守在营地暗哨，嗅到了一丝陌生的气息。',
    secret: '他并不知道，自己面对的是怎样一个怪物。',
    battleData: { hp: 64, atk: [9, 13] }
  },
  driver: {
    name: '出租车司机', char: '司', color: '#e8a23a', role: '路人',
    job: '出租车司机 · 火车站专线', level: '凡人 · 老司机', rankColor: '凡',
    faction: '松山市 · 火车站趴活', weapon: '方向盘 + 一张熟脸',
    skin: '#eebd8f', hair: '#4a3a2a', shirt: '#4a7a5a', pants: '#3a3a44',
    stats: { 武力: 35, 车技: 82, 察言观色: 78, 宰客: 60, 老实: 55 },
    skills: ['黑车大法·未遂', '看人下菜碟', '新二环桥飙车'],
    story: '专混火车站一带拉客的老司机，看人看得准，一瞅林逸就是外地来打工的，寻思着黑他一下子。',
    status: '接过纸条看了一眼，脸立刻绿了。',
    secret: '纸条上的路线和公里数写得一清二楚，这还黑谁去呀？'
  },
  baoanA: {
    name: '小保安', char: '保', color: '#6a8aa5', role: '路人',
    job: '鹏展大厦 · 保安', level: '凡人 · 花架子', rankColor: '凡',
    faction: '鹏展集团', weapon: '一根警棍',
    skin: '#eebd8f', hair: '#2a2a2a', shirt: '#3a5a7a', pants: '#2a3a4a',
    stats: { 武力: 30, 眼力: 45, 敬业: 70, 多嘴: 65, 胆量: 40 },
    skills: ['拦人盘问', '小声嘀咕', '后知后觉'],
    story: '大厦门口的年轻保安，第一眼就把林逸当成了进城告状的民工。',
    status: '警惕地盯着眼前这位“民工”。',
    secret: '差点轰走董事长的贵客——亏得福伯来得及时。'
  },
  baoanB: {
    name: '老保安', char: '卫', color: '#8a6a5a', role: '路人',
    job: '鹏展大厦 · 保安班长', level: '凡人 · 见多识广', rankColor: '凡',
    faction: '鹏展集团', weapon: '一双老花眼',
    skin: '#d9a878', hair: '#b8b8b8', shirt: '#4a6a5a', pants: '#2a3a3a',
    stats: { 武力: 32, 眼力: 70, 察言观色: 72, 稳重: 75, 胆量: 45 },
    skills: ['识人辨客', '息事宁人', '耳提面命'],
    story: '在大厦门口干了十几年的老保安，认得李福，知道轻重。',
    status: '拉着小保安使眼色，生怕闹出乱子。',
    secret: '前两天刚看过《欠我十万零五千》，最怕民工找董事长。'
  },
  wangxinyan: {
    name: '王心妍', char: '妍', color: '#e88ab5', role: '火车上遇到的女孩',
    job: '学生 · 松山一中（暂）', level: '凡人 · 心地善良', rankColor: '凡',
    faction: '松山市 · 书香门第', weapon: '一副耳塞 + 一双会踢人的脚',
    skin: '#f6d8c0', hair: '#4a2a1a', shirt: '#e8a8c8', pants: '#5a4a6a',
    stats: { 武力: 20, 学识: 78, 善良: 95, 警觉: 80, 好奇心: 88 },
    skills: ['暗中提醒', '冷眼旁观', '心生好奇'],
    story: '火车上坐在林逸身边的女孩，秀发如水，皮肤白皙，身高一米六五左右。见骗子设局，悄悄踢腿提醒林逸。',
    status: '望着林逸远去的背影，觉得这人真是与众不同。',
    secret: '她并不知道，这个穿得土气的年轻人，身上背着七八捆钞票。'
  },
  lifu: {
    name: '李福', char: '福', color: '#6a8a8a', role: '楚董事长的秘书',
    job: '鹏展集团 · 董事长秘书', level: '凡人 · 眼力过人', rankColor: '凡',
    faction: '鹏展集团', weapon: '一双火眼金睛',
    skin: '#d9a878', hair: '#3a3a3a', shirt: '#3a5a5a', pants: '#2a3a3a',
    stats: { 武力: 30, 眼力: 90, 察言观色: 88, 稳重: 85, 车技: 92 },
    skills: ['认人辨客', '察言观色', '宾利接送'],
    story: '楚鹏展最亲近的人，公司里虽然没有具体行政职务，但他的话很多时候就代表了董事长的意思。',
    status: '快步迎向林逸，伸出手来。',
    secret: '他知道楚家对林逸的重视程度——连家里的老爷子都出面了。'
  },
  chupengzhan: {
    name: '楚鹏展', char: '楚', color: '#5a9ae8', role: '鹏展集团董事长',
    job: '世界五百强 · 集团董事长', level: '凡人 · 商业巨擘', rankColor: '凡',
    faction: '鹏展集团', weapon: '一支签字笔 + 千亿身家',
    skin: '#e8c8a8', hair: '#2a2a2a', shirt: '#4a6a9a', pants: '#2a3a4a',
    stats: { 武力: 25, 财力: 99, 威势: 92, 眼光: 90, 为人: 88 },
    skills: ['识人善任', '礼贤下士', '千金买马骨'],
    story: '松山市第一大集团鹏展集团的董事长，世界五百强上市企业。为了请林逸出山，连家里的老爷子都出面了。',
    status: '大踏步向林逸走来，亲切地伸出右手。',
    secret: '他请林逸来的真正原因，牵扯到家里面老一辈人的一个约定……'
  }
};
