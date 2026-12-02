import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App';
import { ToastProvider } from './components/Toast';
import './index.css';
// 液态玻璃饰面（色散彩边 / fresnel 高光 / 折射高光带 / 鼠标跟随）。
// 原为悬浮窗共用，此处引入供日程日历的 .flg-glass 复用；不新增 backdrop-filter。
import './floating-liquid-glass.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/* 全局遵循系统减少动态偏好：motion 自动跳过 transform/layout 动画，仅保留安全的透明度过渡 */}
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <App />
      </ToastProvider>
    </MotionConfig>
  </React.StrictMode>,
);
