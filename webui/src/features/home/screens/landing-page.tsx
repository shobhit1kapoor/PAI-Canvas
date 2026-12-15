import { useEffect, useRef, useState } from "react"
import type { CSSProperties } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"
import { CloudArrowUpIcon, NotebookIcon, ShareIcon, SparklesIcon } from "@/components/icons"
import { useLocalBoards } from "@/features/board/local/use-local-boards"
import "./landing-page.css"

const VIDEO_URL = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260809_012548_ef22562c-c0ae-4816-ad9d-f8922af4e6a7.mp4"

/** Full-screen first visit for signed-out web users; existing boards stay under Workspaces. */
export function LandingPage() {
  const navigate = useNavigate()
  const videoRef = useRef<HTMLVideoElement>(null)
  const { createBoard, ready } = useLocalBoards()
  const [menuOpen, setMenuOpen] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)")
    const applyMotionPreference = (): void => {
      setReducedMotion(motionPreference.matches)
      if (motionPreference.matches) videoRef.current?.pause()
      else void videoRef.current?.play().catch(() => undefined)
    }
    applyMotionPreference()
    motionPreference.addEventListener("change", applyMotionPreference)
    document.body.classList.add("pai-landing-active")

    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setMenuOpen(false)
    }
    const closeOnDesktop = (): void => {
      if (window.innerWidth > 720) setMenuOpen(false)
    }
    window.addEventListener("keydown", closeOnEscape)
    window.addEventListener("resize", closeOnDesktop)

    return () => {
      motionPreference.removeEventListener("change", applyMotionPreference)
      window.removeEventListener("keydown", closeOnEscape)
      window.removeEventListener("resize", closeOnDesktop)
      document.body.classList.remove("pai-landing-active")
    }
  }, [])

  const startCanvas = async (): Promise<void> => {
    if (!ready || creating) return
    setCreating(true)
    try {
      const board = await createBoard("Untitled board")
      if (!board) throw new Error("Your local workspace is still starting. Please try again.")
      await navigate({ to: "/local/$boardId", params: { boardId: board.id } })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create a canvas.")
    } finally {
      setCreating(false)
    }
  }

  const closeMenu = (): void => setMenuOpen(false)

  return (
    <main className="pai-landing" id="home">
      {!reducedMotion && (
        <video
          ref={videoRef}
          className="pai-landing__video"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
        >
          <source src={VIDEO_URL} type="video/mp4" />
        </video>
      )}
      <div className="pai-landing__scrim" aria-hidden="true" />

      <div className="pai-landing__page">
        <header className="pai-landing__header">
          <Link className="pai-landing__brand" to="/" aria-label="PAI Canvas home">
            <span className="pai-landing__logo">
              <img src="/pwa-512x512.png" alt="" width={52} height={52} />
            </span>
            <span className="pai-landing__brand-name">PAI Canvas</span>
          </Link>

          <nav className="pai-landing__nav" aria-label="Main navigation">
            <a className="pai-landing__nav-link is-active" href="#home" aria-current="page">Home</a>
            <Link className="pai-landing__nav-link" to="/local">Workspaces</Link>
            <a className="pai-landing__nav-link" href="#capabilities">Features</a>
          </nav>

          <Link className="pai-landing__sign-in" to="/signin">Sign in</Link>

          <button
            type="button"
            className={`pai-landing__menu-toggle${menuOpen ? " is-open" : ""}`}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="pai-mobile-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span /><span /><span />
          </button>
        </header>

        <div
          className={`pai-landing__mobile-overlay${menuOpen ? " is-open" : ""}`}
          hidden={!menuOpen}
          onClick={closeMenu}
        >
          <nav
            id="pai-mobile-navigation"
            className="pai-landing__mobile-sheet"
            aria-label="Mobile navigation"
            onClick={(event) => event.stopPropagation()}
          >
            <a className="pai-landing__mobile-link is-active" href="#home" aria-current="page" onClick={closeMenu}>Home</a>
            <Link className="pai-landing__mobile-link" to="/local" onClick={closeMenu}>Workspaces</Link>
            <a className="pai-landing__mobile-link" href="#capabilities" onClick={closeMenu}>Features</a>
            <Link className="pai-landing__mobile-sign-in" to="/signin" onClick={closeMenu}>Sign in</Link>
          </nav>
        </div>

        <section className="pai-landing__hero" aria-labelledby="pai-landing-title">
          <div className="pai-landing__capability-intro anim" style={{ "--delay": "0.05s" } as CSSProperties}>
            <span className="pai-landing__capability-ring"><NotebookIcon aria-hidden="true" /></span>
            <span className="pai-landing__capability-ring"><SparklesIcon aria-hidden="true" /></span>
            <span className="pai-landing__capability-ring"><ShareIcon aria-hidden="true" /></span>
            <span className="pai-landing__capability-copy">LOCAL-FIRST <i>·</i> AI-READY <i>·</i> SHAREABLE</span>
          </div>

          <h1 className="pai-landing__headline" id="pai-landing-title">
            <span className="pai-landing__headline-line anim" style={{ "--delay": "0.12s" } as CSSProperties}>From rough notes</span>
            <span className="pai-landing__headline-line anim" style={{ "--delay": "0.3s" } as CSSProperties}>to real work.</span>
          </h1>

          <p className="pai-landing__subhead anim" style={{ "--delay": "0.28s" } as CSSProperties}>
            Bring a brief, a question, or a messy set of notes. Build a plan,
            connect ideas, and create interactive tools on one editable canvas.
          </p>

          <div className="pai-landing__actions anim" style={{ "--delay": "0.4s" } as CSSProperties}>
            <button className="pai-landing__primary" type="button" disabled={!ready || creating} onClick={() => void startCanvas()}>
              {!ready ? "Preparing your canvas…" : creating ? "Opening your canvas…" : "Start a canvas"}
            </button>
            <Link className="pai-landing__secondary" to="/local">Explore workspaces <span aria-hidden="true">↗</span></Link>
          </div>
          <p className="pai-landing__reassurance anim" style={{ "--delay": "0.48s" } as CSSProperties}>
            Free to start · Local boards need no account
          </p>
        </section>

        <footer className="pai-landing__footer" id="capabilities" aria-label="PAI Canvas capabilities">
          <div className="pai-landing__capability anim" style={{ "--delay": "0.5s" } as CSSProperties}>
            <span className="pai-landing__capability-symbol">∞</span>
            <span className="pai-landing__capability-label">Local-first boards</span>
          </div>
          <div className="pai-landing__capability anim" style={{ "--delay": "0.58s" } as CSSProperties}>
            <span className="pai-landing__capability-symbol">AI</span>
            <span className="pai-landing__capability-label">Board-aware assistant</span>
          </div>
          <div className="pai-landing__capability anim" style={{ "--delay": "0.66s" } as CSSProperties}>
            <span className="pai-landing__capability-symbol">BYO</span>
            <span className="pai-landing__capability-label">Your model, your key</span>
          </div>
          <div className="pai-landing__capability anim" style={{ "--delay": "0.74s" } as CSSProperties}>
            <CloudArrowUpIcon className="pai-landing__share-symbol" aria-hidden="true" />
            <span className="pai-landing__capability-label">Backups &amp; sharing</span>
          </div>
        </footer>

        <a className="pai-landing__font-credit" href="https://www.onlinewebfonts.com/fonts" target="_blank" rel="noreferrer">
          BubbledotICG-FinePos by OnlineWebFonts · CC BY 4.0
        </a>
      </div>
    </main>
  )
}
