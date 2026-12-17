export interface LetterEasterEgg {
  /** 折叠按钮上的暖心文案 */
  buttonLabel: string;
  /** 附带合影照片的路径（放在 public/media/ 下，支持 .jpg / .png / .webp / .svg） */
  photoUrl?: string;
  /** 拍立得照片底部手写感配文 */
  photoCaption?: string;
  /** 拍立得角落日期 */
  photoDate?: string;
  /** 藏在折页里的悄悄话（默认收起，不剧透纸质手写信） */
  secretNote?: string;
}

export interface LetterConfig {
  /** 信件唯一编号（写入 NFC 链接：https://你的域名/?letter=01&from=nfc） */
  id: string;
  /** 显示在信封和信纸上的编号 */
  numberLabel: string;
  /** 信件标题 */
  title: string;
  /** 信封抬头称呼 */
  recipient: string;
  /** 落款 */
  sender: string;
  /** 写信日期/季节（显示在信封角落；真正的“拆信邮戳日期”会在她碰 NFC 那天自动盖上并云端留存） */
  writtenDate: string;
  /** 火漆印图案（统一使用玫瑰复古烫金纹路 "rose"） */
  sealText: string;
  /** 拆开前印在信封上的提示语 */
  envelopeHint: string;
  /** 语音文件路径（把你录好的 .mp3 或 .m4a 放到 public/media/ 目录下并改这里） */
  audioUrl: string;
  /** 播放器下方的一句暖心提示 */
  voiceNoteSubtitle: string;
  /** 折叠照片与彩蛋文字（默认收起，点击才展开） */
  easterEgg?: LetterEasterEgg;
  /** 为 true 时，在被真正扫 NFC 拆开前，信箱列表里会保持“神秘未拆封”状态 */
  hideContentUntilOpened?: boolean;
}

export const MAILBOX_CONFIG = {
  /** 信箱主标题 */
  mailboxTitle: "给你的有声信箱",
  /** 信箱副标题 */
  mailboxSubtitle: "纸短情长，碰一下就能听见我念给你听",
  /** 暗号锁提示（真实暗号请在 .dev.vars 或 Cloudflare Secret 的 PASSCODE 中配置，本地默认 1211） */
  passcodeHint: "",
  /** 暗号位数（用于前端圆点显示） */
  passcodeLength: 4,
  /** 是否开启纪念日暗号锁（设为 false 可直接免密拆信） */
  passcodeRequired: true,
  /** 直接访问首页且没有带 ?letter= 参数时默认展示的信件 */
  defaultLetterId: "01",
};

/**
 * ✨ 以后每写一封新的手写信，只需要：
 * 1. 把新录好的声音放到 public/media/（比如 letter-02.mp3）
 * 2. 在下面数组里复制一段，改好 id（比如 "02"）、标题、音频路径
 * 3. 在新的 NTAG215 标签里写入链接：https://你的域名/?letter=02&from=nfc
 */
export const LETTERS: LetterConfig[] = [
  {
    id: "01",
    numberLabel: "No.1",
    title: "",
    recipient: "",
    sender: "你的小比",
    writtenDate: "生日快乐",
    sealText: "rose",
    envelopeHint: "轻触火漆印，拆开听我念给你听",
    audioUrl: "/media/letter-01.wav",
    voiceNoteSubtitle: "",
    easterEgg: {
      buttonLabel: "拆开夹在信封里的照片与悄悄话",
      photoUrl: "/media/photo-01.svg",
      photoCaption: "",
      photoDate: "生日快乐",
      secretNote:
        "P.S. 写这封信的时候反复录了好几遍，怕念太快，又怕笑场。不管以后过了多久，只要想听我的声音，随时碰一下这张信纸，我一直都在。",
    },
    hideContentUntilOpened: false,
  },
  /*
   * 以后写第 2 封、第 3 封新信时，把下面这段取消注释并改好 id / writtenDate / audioUrl 即可：
   * {
   *   id: "02",
   *   numberLabel: "No.2",
   *   title: "",
   *   recipient: "",
   *   sender: "你的小比",
   *   writtenDate: "一周年快乐",
   *   sealText: "rose",
   *   envelopeHint: "轻触火漆印，拆开听我念给你听",
   *   audioUrl: "/media/letter-02.mp3",
   *   voiceNoteSubtitle: "",
   *   easterEgg: {
   *     buttonLabel: "拆开夹在信封里的照片与悄悄话",
   *     photoUrl: "/media/photo-02.jpg",
   *     photoCaption: "照片配文",
   *     photoDate: "2027.05",
   *     secretNote: "P.S. 想偷偷写给她的话…",
   *   },
   *   hideContentUntilOpened: false,
   * },
   */
];

export function getLetterById(id: string): LetterConfig | undefined {
  return LETTERS.find((letter) => letter.id === id);
}
