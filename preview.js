// SPDX-License-Identifier: GPL-3.0-only
// A reading aid only. Never store this dictionary or the temporary scene in a project.
(() => {
  "use strict";
  const lexicon=new Map(Object.entries({
    "Retention interval":"保持间隔","Modality":"感觉通道","Immediate":"即时",
    "1 day":"1 天后","1 week":"1 周后","Visual":"视觉","Auditory":"听觉",
    "Vividness rating (1–7)":"鲜明度评分（1–7）","Cue type":"线索类型",
    "Neutral":"中性","Emotional":"情绪性","Involuntary recall rate":"非随意回忆率",
    "Condition":"条件","Group":"组别","Signal":"信号","Absent":"无","Present":"有",
    "Low":"低","High":"高","Response":"反应","False recognition rate":"虚再认率",
    "Hit rate":"命中率","Confidence rating":"信心评分","Response time (ms)":"反应时（ms）",
    "Congruent":"一致","Incongruent":"不一致","Accuracy":"正确率","Score":"得分",
    "Estimate":"估计值","Term":"模型项","Interaction":"交互作用","Contrast":"对比",
    "Time":"时间","Control":"对照组","Experimental":"实验组","Value":"数值",
    "Baseline":"基线","Pretest":"前测","Posttest":"后测","Level":"水平",
    "Training":"训练","Training × time":"训练 × 时间","Related":"相关","Distinctive":"独特",
    "Experimental Procedure":"实验流程",
    "Participants are randomly assigned to one study condition.":"参与者被随机分配至一种学习条件。",
    "Instructions":"指导语","Read words":"阅读单词","Hear words":"听单词",
    "24 items":"24 个词","Distractor task":"干扰任务","2 min":"2 分钟",
    "Recognition test":"再认测验","24 old and 24 new words":"旧词和新词各 24 个",
    "Time Course of a Trial":"单次试验流程","Fixation":"注视点","Prime":"启动刺激",
    "Blank":"空屏","Target":"目标刺激","Response window":"反应窗口",
    "Predicted Recall by Delay and Study Strategy":"不同保持间隔和学习策略下的预测回忆率",
    "Predicted recall (%)":"预测回忆率（%）","Retrieval":"提取练习","Restudy":"重复学习",
    "Recognition Across Three Conditions":"三种条件下的再认表现",
    "Reaction time":"反应时","Response time":"反应时","Reaction time (ms)":"反应时（ms）",
    "False alarm rate":"虚报率","False memory":"错误记忆","Mental imagery":"心理意象",
    "Involuntary memory":"非随意记忆","Recall":"回忆","Recognition":"再认",
    "Vividness":"鲜明度","Memory":"记忆","Delay":"延迟","Session":"场次",
    "Test":"测验","Trial":"试次","Mean":"均值","Standard deviation":"标准差",
    "Standard error":"标准误","Pre":"前测","Post":"后测","Treatment":"处理组",
    "Participant":"参与者","Stimulus":"刺激","Duration":"持续时间"
  }).map(([term,zh])=>[term.toLowerCase(),zh]));

  function create(){
    const edits=new Map(), terms=new Map();
    // Exact matches only. A changed source pair must not inherit an old correction.
    function zhText(en="",ja=""){
      en=en.trim();ja=ja.trim();
      const original=en||ja;
      if(!original)return "";
      const key=JSON.stringify([en,ja]);
      const automatic=lexicon.get(en.toLowerCase().replaceAll("_"," "));
      const fixed=/^[-−+.0-9/ %]+$/.test(original)||/^[A-Z]\d+$/.test(original)||
        (en===ja && ["BOOK","PAGE"].includes(en));
      const value=edits.get(key)??automatic??"";
      if(!fixed)terms.set(key,{key,en,ja,automatic:automatic||"",value});
      return value||original;
    }
    function render(p,a,board,analyses){
      terms.clear();
      const q={...p,lang:"zh",zhText};
      if(p.view==="panels"){
        const {l,scene}=PsyStudio.panels(q,board,analyses);
        return {l:{...l,previewOnly:true},scene};
      }
      const l={...PsyStudio.labels(q,a),previewOnly:true};
      return {l,scene:PsyStudio.draw(q,a,l)};
    }
    function edit(key,text){
      const term=terms.get(key);
      if(!term)return;
      const trimmed=text.trim();
      if(!trimmed||trimmed===term.automatic)edits.delete(key);
      else edits.set(key,trimmed);
    }
    return {render,edit,entries:()=>Array.from(terms.values())};
  }
  globalThis.PsyPreview={create};
})();
