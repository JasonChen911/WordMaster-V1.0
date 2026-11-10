import { lazy, Suspense, useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import { ArrowDown, ArrowUpRight, Download } from 'lucide-react'
import Screenshot from '../components/Screenshot'

const HomeSections = lazy(() => import('./HomeSections'))

function Hero() {
  const reduceMotion = useReducedMotion()
  const stageRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: stageRef, offset: ['start end', 'center center'] })
  const spread = useSpring(scrollYProgress, { stiffness: 65, damping: 24 })
  const leftX = useTransform(spread, [0, 1], [105, -10])
  const rightX = useTransform(spread, [0, 1], [-105, 10])
  const leftRotate = useTransform(spread, [0, 1], [-2, -11])
  const rightRotate = useTransform(spread, [0, 1], [2, 11])
  const sideOpacity = useTransform(spread, [0, 0.5, 1], [0.15, 0.8, 1])
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-wash" aria-hidden="true" />
    <div className="container hero-content">
      <motion.div className="hero-kicker" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
        英语学习，回到真正有效的节奏
      </motion.div>
      <motion.h1 id="hero-title" initial={reduceMotion ? false : { opacity: 0, y: 25 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.72, delay: 0.08 }}>WordMaster</motion.h1>
      <motion.p className="hero-title-cn" initial={reduceMotion ? false : { opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.72, delay: 0.17 }}>让每一次记忆，都更有价值。</motion.p>
      <motion.p className="hero-tagline" initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, delay: 0.26 }}>Learn Smarter. Remember Longer.</motion.p>
      <motion.p className="hero-description" initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, delay: 0.34 }}>面向英语学习者的 AI 陪练背单词软件。FSRS 安排复习，支持 Windows 和 Ubuntu 24.04。</motion.p>
      <motion.div className="hero-actions" initial={reduceMotion ? false : { opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.65, delay: 0.42 }}>
        <Link to="/download/" className="button button-primary"><Download size={17} /> 免费下载 <ArrowUpRight size={16} /></Link>
        <Link to="/#features" className="button button-secondary">了解功能 <ArrowDown size={16} /></Link>
      </motion.div>
      <motion.div className="hero-proof" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }}>Windows / Ubuntu 24.04 <span /> v0.1.0 Beta <span /> 截图来自实际运行界面</motion.div>
      <motion.div ref={stageRef} className="hero-stage" initial={reduceMotion ? false : { opacity: 0, y: 55 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.85, delay: 0.38, ease: [0.22, 0.61, 0.36, 1] }}>
        <div className="app-window hero-main-window">
          <div className="window-bar"><div className="window-dots"><i /><i /><i /></div><span>WordMaster · 学习首页</span><span className="window-chip">真实界面</span></div>
          <Screenshot src="/images/wordmaster-home-real.webp" alt="WordMaster 实际运行的学习首页，显示今日任务、词汇统计和学习入口" width={1075} height={866} priority />
        </div>
        <motion.div className="hero-float hero-float-study" style={reduceMotion ? undefined : { x: leftX, rotate: leftRotate, opacity: sideOpacity }}><Screenshot src="/images/wordmaster-study-real.webp" alt="WordMaster 实际运行的单词学习卡片" width={1081} height={871} /><span>01 / 专注学习</span></motion.div>
        <motion.div className="hero-float hero-float-tutor" style={reduceMotion ? undefined : { x: rightX, rotate: rightRotate, opacity: sideOpacity }}><Screenshot src="/images/wordmaster-tutor-real.webp" alt="WordMaster 实际运行的 AI 导师页面" width={1081} height={871} /><span>02 / AI 辅助</span></motion.div>
      </motion.div>
    </div>
  </section>
}


export default function Home() {
  return <><Hero /><Suspense fallback={<div className="route-loading" role="status">功能内容加载中…</div>}><HomeSections /></Suspense></>
}
