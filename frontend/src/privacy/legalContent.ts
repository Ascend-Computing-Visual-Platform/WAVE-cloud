export const PRIVACY_POLICY_VERSION = "2026-08-03-v3";
export const PRIVACY_POLICY_TITLE = "WAVE 隐私政策";
export const USER_AGREEMENT_TITLE = "WAVE 用户协议";
export const PRIVACY_POLICY_CONTENT = `版本：2026-08-03-v3
生效日期：2026 年 8 月 3 日

个人信息处理者：陈鹏宇（个人开发者）
联系渠道：App 内入口（我的 > 网络与隐私 > 账号与数据删除申请）或官方网站 https://wave-acvp-cloud.site
协作维护团队由 8 名成员组成，不是独立法人，个人信息处理责任由上述个人开发者承担。

WAVE 是 WAVE-cloud 的网页端。你明确同意前，网页不会恢复登录、同步业务数据或上传内容。

同意后，网页会按你的操作处理用户名、显示名称、可选邮箱和头像地址，以及你有权访问的工作区、项目、数据集、模型、任务、指标、有限日志和结果。access token 只保存在当前浏览器本地存储与页面内存；密码只用于当前登录请求，不写入应用日志。

只有你主动选择并提交后，图片或文件才会上传 WAVE-cloud。浏览器本地仅保存政策版本、同意时间、登录会话和必要的界面偏好。退出、401 或撤回时清除 token 和本地会话。生产安全日志原则上不超过 180 日；备份最长 90 日轮换覆盖。

你可在“账户设置 > 隐私”查看政策、撤回同意，或提交账号与数据删除申请。撤回会停止后续请求并清理本地会话，但不会自动删除服务器已有数据。需要查阅、复制、更正、删除或申诉时，请拨打上述电话；我们不会索要密码或 Token。通常 5 个工作日内确认受理，核验完成后 15 个工作日内完成或说明进度。

应用不专门面向未成年人，未满 14 周岁者不得自行注册或使用。WAVE-cloud 生产服务商清单、处理地区和正式公网地址须在上线前按实际部署补充；本版本不得启用未经披露的跨境处理。政策更新后会重新征得同意。`;
export const USER_AGREEMENT_CONTENT = `版本：2026-08-03-v3
生效日期：2026 年 8 月 3 日

服务提供者：陈鹏宇（个人开发者）
联系渠道：App 内入口（我的 > 网络与隐私 > 账号与数据删除申请）或官方网站 https://wave-acvp-cloud.site
本应用由 8 名成员组成的非公司制团队协作维护。

WAVE 提供 WAVE-cloud 的账号登录、项目和任务查看、训练控制面、图片上传、算力试算及服务器端推理。你应使用依法取得授权的账号，只访问获授权资源，并确保上传内容拥有合法权利。禁止越权、攻击、绕过鉴权、上传违法侵权或恶意内容。

queued 仅表示任务已创建并等待执行器，不代表训练开始或完成。测试余额、Mock grant、Mock ledger 和 mock price 不是真实支付或可提现资产。重要结果应独立验证。

你可退出、撤回同意或提交账号与数据删除申请。维护、网络、设备、云服务、执行器和模型可能导致中断或结果偏差。本协议适用中华人民共和国法律，重大更新将清晰通知并按要求重新确认。`;
export type LegalDocumentKind = "privacy" | "agreement";
export function getLegalDocument(kind: LegalDocumentKind) {
  return kind === "privacy" ? { title: PRIVACY_POLICY_TITLE, content: PRIVACY_POLICY_CONTENT } : { title: USER_AGREEMENT_TITLE, content: USER_AGREEMENT_CONTENT };
}
