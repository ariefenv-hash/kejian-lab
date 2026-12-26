import { useTheme } from '../App';
import { M3Button } from './Controls';

export const AboutPage: React.FC = () => {
  const theme = useTheme();
  return (
    <main className="sub-page about">
      <h1>关于、致谢与处置说明</h1>

      <section className="about-block">
        <h2>先致谢</h2>
        <p>先感谢 <b>Google 与 Material Design 团队</b>制作并开放了 Material 3 Expressive 设计语言，以及 AOSP / MDC-Android / Material Color Utilities 中可核查的源码真值。本站的控件、取色与动效全部来自自建实验田对这些真值的重新实现。</p>
        <p>也感谢公开课件资料的整理者提供了「框架层 + 课时层」「六环节教学流」这一组织思路，以及蜡块、小船渡河的演示切入点。</p>
      </section>

      <section className="about-block">
        <h2>版权处置</h2>
        <p>原资料由他人收集整理、并带有第三方版权标记。虽为自用、不涉商用，仍按较严格的口径处置：<b>只提取核心思路与演示逻辑，源码不使用，内容重新撰写</b>。</p>
        <ul>
          <li>原包的框架脚本、器材库、教学层、课时页、样式与工具脚本全部移除，未保留任何原实现文件。</li>
          <li>物理结论属公共学科知识；本课的讲解文字、情境、例题、题目与解析均为本站自编。</li>
          <li>实现改用实验田的 M3E 组件（HCT 取色、竖柄滑块、开关、涟漪、加载指示器）与本站自写的 Canvas / Three.js 演示层。</li>
          <li>不收录教材扫描件、真题原图等第三方素材。</li>
        </ul>
      </section>

      <section className="about-block">
        <h2>3D 虚拟实验：到底是替代什么</h2>
        <p>这里的 3D <b>不是</b>「网页加载不了 Three.js」的降级——Three.js 正常加载、WebGL 正常渲染，随时可以切到实物模式。</p>
        <p>它替代的是<b>课堂里做不了的实物实验</b>：没有水槽、玻璃管、可测速的小船，就很难让学生亲手改变水速、船头方向并反复观察。3D 虚拟装置补的正是这一环，与 2D 示意模式共用同一组物理参数，是同一过程的两种呈现：</p>
        <ul>
          <li><b>2D 示意</b>：矢量箭头、平行四边形、轨迹，适合讲清关系。</li>
          <li><b>3D 虚拟实验</b>：可旋转的装置与运动过程，适合替代动手观察。</li>
        </ul>
      </section>

      <section className="about-block">
        <h2>加一节课有多轻</h2>
        <p>框架层不动：新建 <code>lessons/&lt;id&gt;/lesson.tsx</code> 与 <code>content.ts</code>，在 <code>manifest.json</code> 追加一条，push 即由 CI 校验并自动上线。首页统计、搜索、标签筛选都从目录数据派生。</p>
      </section>

      <M3Button act="to-home" variant="filled" theme={theme} onClick={() => { location.hash = '#/'; }}>返回课件库</M3Button>
    </main>
  );
};
