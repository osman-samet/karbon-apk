import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import karbonEmblem from '../assets/images/karbon_emblem_1797029363973.jpg';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setVisible(false), 850);
    const doneTimer = setTimeout(() => onComplete(), 1200);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050811] text-white"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex flex-col items-center"
          >
            <div className="relative h-24 w-24 overflow-hidden rounded-3xl border border-sky-400/30 shadow-[0_0_40px_rgba(37,99,235,0.45)]">
              <img
                src={karbonEmblem}
                alt="KARBON amblemi"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            <motion.h1
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.16, duration: 0.35 }}
              className="mt-5 font-display text-3xl font-extrabold tracking-[0.22em] text-white"
            >
              KARBON
            </motion.h1>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.28, duration: 0.35 }}
              className="mt-2 text-xs font-medium tracking-wider text-sky-300/80"
            >
              Kişisel Yaşam Merkezi
            </motion.p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
