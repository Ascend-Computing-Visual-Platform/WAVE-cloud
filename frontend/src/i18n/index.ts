import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import common from "./locales/zh-CN/common.json";
import nav from "./locales/zh-CN/nav.json";
import workspace from "./locales/zh-CN/workspace.json";
import workflowsBase from "./locales/zh-CN/workflows.json";
import workflowBlockItems from "./locales/zh-CN/workflow-block-items.json";
import agent from "./locales/zh-CN/agent.json";
import projects from "./locales/zh-CN/projects.json";
import auth from "./locales/zh-CN/auth.json";

const workflows = {
  ...workflowsBase,
  blocks: {
    ...workflowsBase.blocks,
    ...workflowBlockItems,
  },
};

void i18n.use(initReactI18next).init({
  lng: "zh-CN",
  fallbackLng: "zh-CN",
  interpolation: { escapeValue: false },
  resources: {
    "zh-CN": {
      common,
      nav,
      workspace,
      workflows,
      agent,
      projects,
      auth,
    },
  },
});

export default i18n;
