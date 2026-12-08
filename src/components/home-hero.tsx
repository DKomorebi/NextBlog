/** 纯 Tailwind CSS 入场动效，无需额外动画库；减少动态效果时直接显示完整文字。 */
export function HomeHero() {
  return (
    <section
      className="hero relative isolate min-h-[460px] place-items-center justify-items-start pt-[60px] pb-16 before:pointer-events-none before:absolute before:-top-[70px] before:-left-[160px] before:-z-10 before:h-[440px] before:w-[min(640px,95vw)] before:bg-[radial-gradient(ellipse,#2f70680b,transparent_68%)] before:content-[''] md:min-h-[570px] md:pt-16 md:pb-24"
      aria-labelledby="home-title"
    >
      <div className="hero-content block max-w-none p-0 text-left">
        <h1
          id="home-title"
          aria-label="落笔成文，滴墨成光。"
          className="m-0 text-[clamp(42px,10vw,58px)] leading-[1.35] font-medium tracking-[0.035em] md:text-[clamp(42px,5.6vw,76px)]"
        >
          <span className="block overflow-hidden pb-[0.08em]">
            <span className="block animate-hero-reveal">落笔成文，</span>
          </span>
          <span className="block overflow-hidden pb-[0.08em]">
            <span className="block animate-hero-reveal [animation-delay:160ms]">
              滴墨<span className="text-primary">成光。</span>
            </span>
          </span>
        </h1>
        <p className="mt-6 mb-0 animate-hero-reveal text-base text-muted [animation-delay:320ms] [animation-duration:1s] md:mt-[30px] md:text-[17px]">
          dimo · 记录技术与生活。
        </p>
        <a
          className="btn btn-outline mt-[26px] min-h-[42px] animate-hero-reveal border-[#abbab0] px-[22px] font-normal text-primary transition-all duration-300 ease-out [animation-delay:420ms] [animation-duration:1s] hover:border-primary hover:bg-primary hover:text-primary-content md:mt-8"
          href="#articles"
        >
          开始阅读
        </a>
      </div>
    </section>
  );
}
