import { useState, useEffect, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUp } from 'lucide-react';
import { SPRING_FAB } from './Motion';
import { useI18n } from '../stores/languageStore';
import { useLiquidGlass } from '../hooks/useLiquidGlass';

const SCROLL_THRESHOLD = 300;

export function ScrollToTopButton({
  scrollRef,
}: {
  scrollRef: React.RefObject<HTMLDivElement | null>;
}): ReactNode {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  const [hovered, setHovered] = useState(false);
  // 液态玻璃：鼠标跟随高光 + hover 唤醒流光（只写 CSS 变量，不触发重渲染）
  const {
    ref: glassRef,
    onMouseMove: onGlassMove,
    onMouseLeave: onGlassLeave,
  } = useLiquidGlass<HTMLButtonElement>();

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const handler = () => setShow(el.scrollTop > SCROLL_THRESHOLD);
    el.addEventListener('scroll', handler, { passive: true });
    return () => el.removeEventListener('scroll', handler);
  }, [scrollRef]);

  const scrollToTop = () => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.button
          key="scroll-to-top"
          onClick={scrollToTop}
          onMouseEnter={() => setHovered(true)}
          initial={{ opacity: 0, scale: 0.6, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.6, y: 20 }}
          transition={SPRING_FAB}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          className="fixed bottom-[88px] right-6 z-[35] w-14 h-14 rounded-full
                               flex items-center justify-center cursor-pointer
                               flg-glass text-white shadow-lg hover:shadow-xl
                               bg-[linear-gradient(135deg,rgba(59,130,246,0.62),rgba(147,51,234,0.5))]"
          style={{
            // 液态玻璃体：毛玻璃模糊 + 提饱和（56×56 元素，读取量 ~31K，远低于 3M 预算）
            backdropFilter: 'blur(16px) saturate(150%)',
            WebkitBackdropFilter: 'blur(16px) saturate(150%)',
            // 保留玻璃 jelly 变量过渡的同时让 hover 阴影也平滑过渡
            transition:
              'box-shadow 0.3s ease, --flg-mx 0.12s var(--flg-follow-pos), --flg-my 0.12s var(--flg-follow-pos), --flg-glow 0.32s var(--flg-follow-glow)',
          }}
          ref={glassRef}
          onMouseMove={onGlassMove}
          onMouseLeave={() => {
            setHovered(false);
            onGlassLeave();
          }}
          aria-label={t('common.backToTop')}
          data-scroll-top
        >
          <ArrowUp className="w-6 h-6" />

          {/* 提示气泡 */}
          <AnimatePresence>
            {hovered && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.95 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="absolute bottom-full mb-3 right-0
                                           px-3 py-1.5 rounded-lg
                                           text-caption font-medium whitespace-nowrap
                                           pointer-events-none
                                           text-text 
                                           flg-glass bg-white/75 dark:bg-zinc-800/75
                                           border border-[var(--color-border)]
                                           shadow-lg"
                style={{
                  // 气泡同样走玻璃体：毛玻璃模糊透出底层内容
                  backdropFilter: 'blur(12px) saturate(150%)',
                  WebkitBackdropFilter: 'blur(12px) saturate(150%)',
                }}
              >
                {t('common.backToTop')}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.button>
      )}
    </AnimatePresence>
  );
}
