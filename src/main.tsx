import { MotionConfig, motion, useReducedMotion } from 'framer-motion';
import { type CSSProperties, type KeyboardEvent, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useGallery } from './gallery-store';
import { cover, logo, studies } from './studies';
import './style.css';

function Gallery() {
  const reduceMotion = useReducedMotion();
  const { selected, actualSize, select, move, toggleSize } = useGallery();
  const stage = useRef<HTMLDivElement>(null);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const study = studies[selected];

  useEffect(() => {
    if (stage.current) stage.current.scrollTo(0, 0);
    selectedButton.current?.scrollIntoView({block: "nearest", inline: "nearest"});
  }, [selected, actualSize]);

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (direction) move(direction);
    else if (event.key === 'Home') select(0);
    else if (event.key === 'End') select(studies.length - 1);
    else return;

    event.preventDefault();
    requestAnimationFrame(() => selectedButton.current?.focus());
  }

  return (
    <MotionConfig reducedMotion="user">
      <main className="gallery">
        <header
          className="masthead"
          style={cover ? ({ '--cover': `url("${cover}")` } as CSSProperties) : undefined}
        >
          <div className="masthead-content">
            <div className="flex items-center gap-3">
              {logo && <img className="brand-logo" src={logo} alt="" />}
              <span className="brand-name">V-AMPERE</span>
            </div>
            <h1>Galería de diseño</h1>
            <p className="collection">Cyber-Prism <span aria-hidden="true">/</span> Fase 1</p>
          </div>
        </header>

        {study ? (
          <section className="workspace" aria-label="Mockups de la interfaz">
            <div className="filmstrip" role="tablist" aria-label="Vistas" onKeyDown={onTabKey}>
              {studies.map((item, index) => (
                <button
                  key={item.id}
                  ref={index === selected ? selectedButton : null}
                  className="study-tab"
                  role="tab"
                  id={`tab-${item.id}`}
                  aria-controls="study-panel"
                  aria-selected={index === selected}
                  tabIndex={index === selected ? 0 : -1}
                  onClick={() => select(index)}
                >
                  <img src={item.src} alt="" draggable="false" />
                  <span>{item.title}</span>
                </button>
              ))}
            </div>
            <div className="inspection" role="tabpanel" id="study-panel" aria-labelledby={`tab-${study.id}`}>
              <div className="toolbar">
                <div>
                  <h2>{study.title}</h2>
                  <p className="description">{study.description}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button className="toolbar-button zoom" onClick={toggleSize} aria-pressed={actualSize}>
                    {actualSize ? '100 %' : 'Ajustar'}
                  </button>
                  <div className="navigation flex" aria-label="Cambiar de vista">
                    <button className="toolbar-button" aria-label="Vista anterior" onClick={() => move(-1)}>
                      <span aria-hidden="true">‹</span>
                    </button>
                    <button className="toolbar-button" aria-label="Vista siguiente" onClick={() => move(1)}>
                      <span aria-hidden="true">›</span>
                    </button>
                  </div>
                </div>
              </div>
              <div
                className={actualSize ? 'stage stage-actual' : 'stage'}
                ref={stage}
                tabIndex={actualSize ? 0 : undefined}
                aria-label={actualSize ? 'Vista a tamaño real desplazable' : undefined}
              >
                <motion.img
                  key={study.id}
                  src={study.src}
                  alt={`Mockup de ${study.title}`}
                  draggable="false"
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.16 }}
                />
              </div>
            </div>
          </section>
        ) : (
          <p className="empty">Añade los mockups PNG en mockups/stitch para abrirlos en la galería.</p>
        )}
      </main>
    </MotionConfig>
  );
}

createRoot(document.getElementById('root')!).render(<Gallery />);
