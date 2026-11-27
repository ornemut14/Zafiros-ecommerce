import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { useCart } from '../context/CartContext';
import CategoryTabs from '../components/CategoryTabs';
import ProductCard from '../components/ProductCard';
import CartPanel from '../components/CartPanel';
import CategoryModal from '../components/CategoryModal';
import ProductDetail from '../components/ProductDetail';
import Hero from '../components/Hero';
import { useAuth } from '../context/AuthContext';
import CartIcon from '../icons/cart.svg?react';
import editorialLifestyle from '../assets/editorial.png';

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function productPath(product) {
  const slug = slugify(product?.name) || 'producto';
  return `/producto/${slug}-${product.id}`;
}

function productIdFromPath(pathname) {
  const match = /^\/producto\/.+-(\d+)\/?$/.exec(pathname || '');
  return match ? Number(match[1]) : null;
}

export default function StorePage({ onContact, homeSignal }) {
  const { isAdmin } = useAuth();
  const { add, count } = useCart();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [active, setActive] = useState('Todas');
  const [activeMaterial, setActiveMaterial] = useState('Todos');
  const [productSearch, setProductSearch] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState(null);
  const [showCart, setShowCart] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productNotFound, setProductNotFound] = useState(false);
  const [showCatalog, setShowCatalog] = useState(false);
  const savedScrollY = useRef(0);
  const skipPopStateRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const PAGE_SIZE = 8;
  const [shownCount, setShownCount] = useState(PAGE_SIZE);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [cats, prods, cfg] = await Promise.all([
        api.getCategories(),
        api.getProducts(),
        api.getConfig(),
      ]);
      setCategories(cats);
      setProducts(prods);
      setWhatsappNumber(cfg.whatsapp_number);
      // Materiales en llamada separada y tolerante: si el backend aún no
      // tiene el endpoint, la tienda sigue funcionando sin filtro.
      try {
        setMaterials(await api.getMaterials());
      } catch {
        setMaterials([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, []);

  function openProductFromPath(pathname, options = {}) {
    const id = productIdFromPath(pathname);
    if (!id) {
      setSelectedProduct(null);
      setProductNotFound(false);
      return;
    }
    setShowCatalog(false);
    setSelectedProduct({ id });
    setProductNotFound(false);
    if (options.scrollTop) window.scrollTo({ top: 0, behavior: 'auto' });

    api.getProduct(id)
      .then((product) => {
        setSelectedProduct(product);
        const canonical = productPath(product);
        if (pathname !== canonical) {
          window.history.replaceState({ productId: product.id }, '', canonical);
        }
      })
      .catch((err) => {
        setSelectedProduct({ id });
        setProductNotFound(err?.message || 'Producto no encontrado.');
      });
  }

  useEffect(() => {
    if (productIdFromPath(window.location.pathname)) {
      openProductFromPath(window.location.pathname, { scrollTop: true });
    }

    function onPopState() {
      if (skipPopStateRef.current) {
        skipPopStateRef.current = false;
        return;
      }
      if (productIdFromPath(window.location.pathname)) {
        openProductFromPath(window.location.pathname, { scrollTop: true });
      } else {
        setSelectedProduct(null);
        setProductNotFound(false);
      }
    }

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // El header/footer (App) pide volver al inicio: cerrar catálogo y detalle
  // para que los anchors (inicio, coleccion, productos, nosotros) existan de nuevo.
  useEffect(() => {
    if (!homeSignal) return;
    if (productIdFromPath(window.location.pathname)) {
      skipPopStateRef.current = true;
      window.history.pushState({}, '', '/');
    }
    setSelectedProduct(null);
    setProductNotFound(false);
    setShowCatalog(false);
  }, [homeSignal]);

  // Al cambiar filtros o búsqueda, volver a mostrar solo la primera tanda
  useEffect(() => { setShownCount(PAGE_SIZE); }, [active, activeMaterial, productSearch]);

  const visible = products.filter((p) => {
    const byCat = active === 'Todas' || p.category_name === active;
    const byMat = activeMaterial === 'Todos' || p.material_name === activeMaterial;
    const q = productSearch.trim().toLowerCase();
    const byText = !q || p.name.toLowerCase().includes(q);
    return byCat && byMat && byText;
  });

  const shown = visible.slice(0, shownCount);
  const remaining = visible.length - shown.length;

  function clearFilters() {
    setActive('Todas');
    setActiveMaterial('Todos');
    setProductSearch('');
  }

  function renderFilters() {
    const hasActiveFilters = active !== 'Todas' || activeMaterial !== 'Todos' || productSearch;
    return (
      <>
        <div className="store-filter">
          <input
            className="store-search"
            type="text"
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder="Buscar pieza..."
            aria-label="Buscar producto"
          />
        </div>
        <div className="filter-bar">
          <div className="mat-row">
            <span className="mat-label">Categoría</span>
            <div className="mat-pills">
              <button
                className={`cat-pill${active === 'Todas' ? ' active' : ''}`}
                onClick={() => setActive('Todas')}
              >
                Todas
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  className={`cat-pill${active === c.name ? ' active' : ''}`}
                  onClick={() => setActive(c.name)}
                >
                  {c.name}
                </button>
              ))}
              {isAdmin && (
                <button className="cat-pill cat-add" onClick={() => setShowCategoryModal(true)}>
                  + Nueva
                </button>
              )}
            </div>
          </div>
          {materials.length > 0 && (
            <div className="mat-row">
              <span className="mat-label">Material</span>
              <div className="mat-pills">
                <button
                  className={`cat-pill${activeMaterial === 'Todos' ? ' active' : ''}`}
                  onClick={() => setActiveMaterial('Todos')}
                >
                  Todos
                </button>
                {materials.map((m) => (
                  <button
                    key={m.id}
                    className={`cat-pill${activeMaterial === m.name ? ' active' : ''}`}
                    onClick={() => setActiveMaterial(m.name)}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {hasActiveFilters && (
            <button className="filter-clear" onClick={clearFilters} title="Borrar filtros">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <line x1="9" y1="9" x2="15" y2="15" />
                <line x1="15" y1="9" x2="9" y2="15" />
              </svg>
              Limpiar filtros
            </button>
          )}
        </div>
      </>
    );
  }

  function renderResults() {
    if (loading) return (
      <div className="empty">
        <div className="empty-icon" aria-hidden="true">✦</div>
        <p className="empty-text">Cargando piezas…</p>
      </div>
    );
    if (error) {
      return (
        <div className="empty">
          <span className="empty-eyebrow">Zafiros</span>
          <div className="empty-icon" aria-hidden="true">—</div>
          <h3 className="empty-title">Algo no salió bien</h3>
          <div className="empty-divider" />
          <p className="empty-text">{error}</p>
          <button className="btn solid" onClick={loadAll}>
            Reintentar
          </button>
        </div>
      );
    }
    if (visible.length === 0) {
      return (
        <div className="empty">
          <span className="empty-eyebrow">Sin resultados</span>
          <div className="empty-icon" aria-hidden="true">✦</div>
          <h3 className="empty-title">No hay piezas con esos filtros</h3>
          <div className="empty-divider" />
          <p className="empty-text">Probá con otra búsqueda o limpiá los filtros para ver toda la colección.</p>
          <button className="btn" onClick={clearFilters}>
            Limpiar filtros
          </button>
        </div>
      );
    }
    return (
      <>
        <div className="grid">
          {shown.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onAdd={handleAdd}
              onSelect={openDetail}
            />
          ))}
        </div>
        {remaining > 0 && (
          <div className="explore-more">
            <button
              className="btn"
              onClick={() => setShownCount((n) => n + PAGE_SIZE)}
            >
              Ver más ({remaining} {remaining === 1 ? 'pieza' : 'piezas'})
            </button>
          </div>
        )}
      </>
    );
  }

  function handleAdd(product) {
    add(product.id, Number(product.stock));
  }

  function goToCatalog() {
    setActive('Todas');
    requestAnimationFrame(() => {
      document.getElementById('productos')?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  function openDetail(product) {
    savedScrollY.current = window.scrollY;
    setSelectedProduct(product);
    setProductNotFound(false);
    const path = productPath(product);
    if (window.location.pathname !== path) {
      window.history.pushState({ productId: product.id }, '', path);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function closeDetail() {
    setSelectedProduct(null);
    setProductNotFound(false);
    if (productIdFromPath(window.location.pathname)) {
      if (window.history.length > 1) {
        skipPopStateRef.current = true;
        window.history.back();
      } else {
        window.history.replaceState({}, '', '/');
      }
    }
    requestAnimationFrame(() => {
      window.scrollTo(0, savedScrollY.current);
    });
  }

  // Catálogo completo: vista propia con todo, reutilizando los filtros.
  function openCatalog() {
    savedScrollY.current = window.scrollY;
    clearFilters();
    setShowCatalog(true);
    window.scrollTo(0, 0);
  }

  function closeCatalog() {
    setShowCatalog(false);
    requestAnimationFrame(() => {
      window.scrollTo(0, savedScrollY.current);
    });
  }

  const detailProduct = selectedProduct
    ? products.find((p) => String(p.id) === String(selectedProduct.id)) || (selectedProduct.name ? selectedProduct : null)
    : null;
  const detailLoading = Boolean(selectedProduct && !detailProduct && !productNotFound);

  useEffect(() => {
    if (!selectedProduct) return;
    // En móvil el navegador puede restaurar scroll previo/footer; forzar inicio del detalle.
    const scrollToDetailTop = () => {
      const el = document.getElementById('product-detail-top');
      if (el) {
        const headerH = document.querySelector('.site-header')?.getBoundingClientRect().height || 0;
        const top = Math.max(window.scrollY + el.getBoundingClientRect().top - headerH - 8, 0);
        window.scrollTo({ top, behavior: 'auto' });
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    scrollToDetailTop();
    const raf = requestAnimationFrame(scrollToDetailTop);
    const t1 = setTimeout(scrollToDetailTop, 60);
    const t2 = setTimeout(scrollToDetailTop, 220);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [selectedProduct?.id, detailLoading, productNotFound, detailProduct?.image_url]);

  return (
    <>
      {selectedProduct ? (
        <ProductDetail
          product={detailProduct}
          loading={detailLoading}
          notFound={productNotFound}
          onBack={closeDetail}
        />
      ) : showCatalog ? (
        <main>
          <button className="btn back-link" onClick={closeCatalog}>
            ← Volver a la tienda
          </button>
          <div className="shop-head">
            <div>
              <span className="section-eyebrow">Zafiros</span>
              <h2>Catálogo completo</h2>
              <p>
                {products.length === 1
                  ? '1 pieza en total'
                  : `${products.length} piezas en total`}
              </p>
            </div>
          </div>
          {renderFilters()}
          {renderResults()}
        </main>
      ) : (
        <>
          <Hero onVerProductos={goToCatalog} />
          <CategoryTabs
            categories={categories}
            active={active}
            onSelect={setActive}
            isAdmin={isAdmin}
            onAddCategory={() => setShowCategoryModal(true)}
          />

          <main id="productos">
            <div className="shop-head">
              <div>
                <span className="section-eyebrow">Catálogo</span>
                <h2>
                  {active === 'Todas' ? 'Todas las piezas' : active}
                  {activeMaterial !== 'Todos' ? ` · ${activeMaterial}` : ''}
                </h2>
                <p>
                  {visible.length === 1
                    ? '1 pieza disponible'
                    : `${visible.length} piezas disponibles`}
                  {' '}— elegidas para acompañar cada momento.
                </p>
              </div>
              <button className="link-arrow" onClick={openCatalog}>Ver todos →</button>
            </div>

            {renderFilters()}
            {renderResults()}
          </main>

          <section className="split">
            <div className="split-media">
              <img src={editorialLifestyle} alt="Modelo con aro dorado Zafiros" loading="lazy" />
            </div>
            <div className="split-text">
              <span className="section-eyebrow">Editorial</span>
              <h2>Joyas para cada historia.</h2>
              <p>
                Descubrí piezas pensadas para acompañarte en cada ocasión —
                del día a día a esos momentos que querés recordar siempre.
              </p>
              <ul className="split-list">
                <li>Materiales nobles de uso diario</li>
                <li>Diseño atemporal, delicado y versátil</li>
                <li>Atención personalizada por WhatsApp</li>
              </ul>
              <button className="btn solid" onClick={() => (onContact ? onContact() : goToCatalog())}>
                Conocer más
              </button>
            </div>
          </section>

          <section className="brand-band" id="nosotros">
            <span className="section-eyebrow">Nuestra casa</span>
            <h2>ZAFIROS</h2>
            <p>Detalles que hacen especial lo cotidiano. Una joyería boutique que celebra la elegancia silenciosa.</p>
            <div className="hairline" />
          </section>

          <section className="perks">
            <div className="perks-inner">
              <div className="perk"><strong>Envíos a todo el país</strong><span>Despacho rápido y seguro</span></div>
              <div className="perk"><strong>Compra segura</strong><span>Atención directa por WhatsApp</span></div>
              <div className="perk"><strong>Calidad garantizada</strong><span>Piezas elegidas una por una</span></div>
            </div>
          </section>

          <section className="newsletter">
            <span className="section-eyebrow">Quedate cerca</span>
            <h2>Novedades y piezas especiales</h2>
            <p>Seguinos para ver nuevos ingresos, reposiciones y piezas especiales antes que nadie.</p>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <a
                className="btn solid"
                href="https://instagram.com/zafiros_joyass"
                target="_blank"
                rel="noopener noreferrer"
              >
                Instagram
              </a>
              <button className="btn" onClick={() => (onContact ? onContact() : goToCatalog())}>
                WhatsApp
              </button>
            </div>
          </section>
        </>
      )}

      <button className="fab" onClick={() => setShowCart(true)} aria-label="Abrir carrito">
        <CartIcon className="cart-icon" />
        {count > 0 && <div className="count">{count}</div>}
      </button>

      {showCart && (
        <CartPanel
          products={products}
          whatsappNumber={whatsappNumber}
          onClose={() => setShowCart(false)}
          onCheckoutSuccess={() => setShowCart(false)}
        />
      )}

      {showCategoryModal && (
        <CategoryModal
          onClose={() => setShowCategoryModal(false)}
          onSave={async (name) => {
            await api.createCategory(name);
            await loadAll();
          }}
        />
      )}
    </>
  );
}
