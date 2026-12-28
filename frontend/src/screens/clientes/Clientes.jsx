import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import GuestForm from '../../components/GuestForm';
import Icon from '../../components/Icon';
import { Actions, Button, Confirmation, Feedback, Field, Modal, PageHeading } from '../../components/UI';
import { formatDate, localDateISO } from '../../utils/dates';
import { normalizeDni } from '../../utils/dni';
import { useAction } from '../../hooks/useAction';
import { useResource } from '../../hooks/useResource';
import ClientDetails from './ClientDetails';
import styles from './Clientes.module.css';

const additionalFields = [
  ['telefono', 'Teléfono'], ['empresa_id', 'Empresa'],
];
const allFields = [['dni', 'DNI'], ['nombre', 'Nombre o apellido'], ...additionalFields];

function ClientTable({ guests, dni, onOpen }) {
  const day = new Date();
  const today = localDateISO(day);
  day.setDate(day.getDate() + 1);
  const tomorrow = localDateISO(day);

  return (
    <div className={styles.tableFrame}>
      <table aria-label="Resultados de clientes" className={styles.clientTable}>
        <thead>
          <tr>{['Cliente', 'Empresa', 'Habitación', 'Estado', 'Salida prevista'].map((label) => (
            <th key={label} scope="col">{label}</th>
          ))}</tr>
        </thead>
        <tbody>
          {guests.map((guest) => {
            const staying = Boolean(guest.activo && guest.habitacion_id);
            const departure = staying && guest.hospedaje_hasta;
            const relativeDay = departure === today ? 'Hoy' : departure === tomorrow ? 'Mañana' : '';
            return (
              <tr
                key={guest.id}
                data-staying={staying}
                data-dni-match={Boolean(dni && normalizeDni(dni) === normalizeDni(guest.dni))}
                onClick={(event) => onOpen(guest, event.currentTarget.querySelector('button'))}
              >
                <th scope="row">
                  <button type="button" className={styles.clientName} aria-describedby={`client-dni-${guest.id}`}>
                    {guest.nombre} {guest.apellido}
                  </button>
                  <span id={`client-dni-${guest.id}`} className={styles.secondary}>{guest.dni ? `DNI ${guest.dni}` : 'Sin DNI registrado'}</span>
                  <Icon name="chevronRight" className={styles.openArrow} />
                </th>
                <td className={styles.company}>{guest.empresa || '—'}</td>
                <td className={styles.room}>
                  {staying && guest.habitacion_numero != null
                    ? <><span className={styles.roomLabel}>Habitación </span>{guest.habitacion_numero}</>
                    : '—'}
                </td>
                <td className={styles.state}>
                  {staying ? <span className={styles.occupied}>Hospedado</span>
                    : <span className={styles.secondary}>{guest.archivado ? 'Archivado' : 'Sin estadía activa'}</span>}
                </td>
                <td className={styles.departure}>
                  <span className={styles.dateLabel} aria-hidden="true">Salida </span>
                  {departure ? (
                    <time dateTime={departure}>
                      {relativeDay && <strong data-today={departure === today}>{relativeDay}</strong>}
                      <span>{formatDate(departure)}</span>
                    </time>
                  ) : staying ? 'Sin fecha' : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ClientEditor({ guest, initialDni, onClose, onSaved, onOpenGuest, onConflict }) {
  const action = useAction();

  async function save(values) {
    const client = await action.run(() => api.saveGuest(guest?.id, values), onConflict);
    if (client) onSaved(guest ? 'Cliente actualizado.' : 'Cliente guardado.', guest ? null : client);
  }

  return (
    <Modal title={guest ? 'Editar cliente' : 'Nuevo cliente'} onClose={onClose} busy={action.busy}>
      <GuestForm
        guest={guest}
        initialDni={initialDni}
        onSave={save}
        onCancel={onClose}
        onOpenGuest={guest ? undefined : onOpenGuest}
        busy={action.busy}
      />
      <Feedback error={action.error} />
    </Modal>
  );
}

export default function Clientes() {
  const location = useLocation();
  const navigate = useNavigate();
  const [filters, setFilters] = useState({});
  const [preferExactDni, setPreferExactDni] = useState(false);
  const [showAdditional, setShowAdditional] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedGuest, setSelectedGuest] = useState(null);
  const [modal, setModal] = useState(() => location.state?.nuevoDni
    ? { type: 'edit', initialDni: location.state.nuevoDni }
    : null);
  const [notice, setNotice] = useState('');
  const [archived, setArchived] = useState(false);
  const query = new URLSearchParams({ ...filters, page });
  if (archived) query.set('archivados', '1');
  if (preferExactDni) {
    query.delete('dni');
    query.set('dni_exacto', filters.dni);
  }
  const resource = useResource(`/clientes?${query}`);
  const companies = useResource('/empresas', { timeoutMs: 10_000, validate: Array.isArray });
  const companyFilterName = companies.data?.find(({ id }) => String(id) === filters.empresa_id)?.nombre;
  const tryPartial = preferExactDni && resource.data?.total === 0;
  const action = useAction();
  const close = () => setModal(null);
  const searchTimer = useRef(null);
  const searchInput = useRef(null);
  const searchForm = useRef(null);
  const additionalToggle = useRef(null);
  const newClientButton = useRef(null);
  const returnToList = useRef(null);
  const lastPage = Math.max(1, resource.data?.pages ?? page);

  useEffect(() => {
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    const timer = setTimeout(resource.reload, midnight.getTime() - Date.now());
    return () => clearTimeout(timer);
  }, [resource.reload]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);
  useEffect(() => {
    if (location.state?.nuevoDni) navigate(location.pathname, { replace: true });
  }, [location.pathname, location.state, navigate]);
  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [page, lastPage]);
  useEffect(() => {
    if (tryPartial) setPreferExactDni(false);
  }, [tryPartial]);

  useEffect(() => {
    if (selectedGuest || !returnToList.current) return;
    const { button, scrollY } = returnToList.current;
    returnToList.current = null;
    if (button?.isConnected) {
      window.scrollTo(0, scrollY);
      button.focus({ preventScroll: true });
    } else {
      searchInput.current.focus();
    }
  }, [selectedGuest]);

  function search(nextFilters, exactDni = false) {
    clearTimeout(searchTimer.current);
    setFilters(Object.fromEntries(
      Object.entries(nextFilters).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value),
    ));
    setPreferExactDni(exactDni && Boolean(normalizeDni(nextFilters.dni)));
    setPage(1);
    setNotice('');
  }

  function scheduleSearch(event) {
    const next = Object.fromEntries(new FormData(event.currentTarget));
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => search(next), 300);
  }

  function removeFilter(name) {
    const form = searchForm.current;
    const input = form.elements.namedItem(name);
    input.value = '';
    search(Object.fromEntries(new FormData(form)));
    const focusTarget = input.getClientRects().length ? input : additionalToggle.current;
    focusTarget.focus();
  }

  function saved(message, newGuest) {
    setModal(newGuest ? { type: 'assign', guest: newGuest } : null);
    setNotice(message);
    resource.reload();
    modal.reload?.();
  }

  function assignRoom(guest) {
    navigate('/recepcion', { state: { titular: guest } });
  }

  function openGuest(guest, button) {
    returnToList.current = { button, scrollY: window.scrollY };
    setNotice('');
    setSelectedGuest(guest);
  }

  function refreshConflict(error) {
    if (error.status !== 409 || !modal.guest) return;
    modal.reload?.();
    resource.reload();
  }

  async function changeArchive() {
    const { guest } = modal;
    if (await action.run(() => guest.archivado
      ? api.saveGuest(guest.id, { version: guest.version, archivado: false })
      : api.archiveGuest(guest), refreshConflict)) {
      returnToList.current = { button: null };
      setSelectedGuest(null);
      saved(guest.archivado ? 'Cliente restaurado.' : 'Cliente archivado.');
    }
  }

  const filterCount = Object.keys(filters).length;
  const hasFilters = filterCount > 0;
  const unmatchedDni = filterCount === 1 ? normalizeDni(filters.dni) : '';
  const total = resource.data?.total ?? 0;

  return (
    <>
      <div className={styles.clientsScreen} hidden={Boolean(selectedGuest)}>
        <PageHeading title="Clientes">
          <Actions>
            <Button aria-pressed={archived} onClick={() => { setArchived(!archived); setPage(1); setNotice(''); }}>
              {archived ? 'Volver al listado' : 'Ver archivados'}
            </Button>
            <Button ref={newClientButton} variant="primary" onClick={() => setModal({ type: 'edit' })}>Nuevo cliente</Button>
          </Actions>
        </PageHeading>
        <form ref={searchForm} className={styles.filters} role="search" aria-label="Buscar clientes" onInput={scheduleSearch} onSubmit={(event) => {
          event.preventDefault();
          search(Object.fromEntries(new FormData(event.currentTarget)), true);
        }} onReset={() => search({})}>
          <div className={styles.primaryFilters}>
            <Field label="DNI"><input ref={searchInput} name="dni" inputMode="numeric" autoComplete="off" placeholder="Completo o parcial" /></Field>
            <Field label="Nombre o apellido"><input name="nombre" /></Field>
            <Actions>
              <Button ref={additionalToggle} variant="quiet" aria-label="Filtros adicionales" aria-expanded={showAdditional} aria-controls="client-additional-filters" onClick={() => setShowAdditional((open) => !open)}>
                Filtros
              </Button>
              <Button type="submit" variant="primary"><Icon name="search" />Buscar</Button>
              <Button type="reset" variant="quiet">Limpiar</Button>
            </Actions>
          </div>
          <div id="client-additional-filters" className={styles.additionalFilters} hidden={!showAdditional}>
            <Field label="Teléfono"><input name="telefono" type="tel" /></Field>
            <Field label="Empresa">
              <select name="empresa_id" disabled={!companies.data}>
                <option value="">Todas las empresas</option>
                {companies.data?.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
              </select>
            </Field>
            {companies.error && <Actions><Feedback error="No se pudieron consultar las empresas." /><Button onClick={companies.reload}>Reintentar</Button></Actions>}
          </div>
          {hasFilters && (
            <div className={styles.appliedFilters}>
              <span>Filtros activos</span>
              <ul aria-label="Filtros activos">
                {allFields.filter(([name]) => filters[name]).map(([name, label]) => (
                  <li key={name}>
                    <button
                      type="button"
                      className={styles.filterChip}
                      aria-label={`Quitar filtro ${label} ${name === 'empresa_id' ? companyFilterName ?? filters[name] : filters[name]}`}
                      onClick={() => removeFilter(name)}
                    >
                      <span><strong>{label}</strong> {name === 'empresa_id' ? companyFilterName ?? filters[name] : filters[name]}</span>
                      <span className={styles.removeMark} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {notice && <Feedback>{notice}</Feedback>}
        </form>
        <section className={styles.results} aria-labelledby="client-results-heading">
          <div className={styles.resultHeading}>
            <h2 id="client-results-heading">{archived ? 'Clientes archivados' : hasFilters ? 'Resultados de búsqueda' : 'Listado de clientes'}</h2>
            {total > 0 && (
              <nav className={styles.pagination} aria-label="Páginas de clientes">
                <span>{total} {total === 1 ? 'cliente' : 'clientes'}{lastPage > 1 && ` · Página ${page} de ${lastPage}`}</span>
                {lastPage > 1 && (
                  <Actions>
                    <Button aria-label="Anterior" onClick={() => setPage(page - 1)} disabled={page <= 1}><Icon name="chevronLeft" /></Button>
                    <Button aria-label="Siguiente" onClick={() => setPage(page + 1)} disabled={page >= lastPage}><Icon name="chevronRight" /></Button>
                  </Actions>
                )}
              </nav>
            )}
          </div>
          {(resource.loading || tryPartial) && <Feedback>Cargando clientes…</Feedback>}
          {resource.error && <Actions><Feedback error={resource.error} /><Button onClick={resource.reload}>Reintentar</Button></Actions>}
          {resource.data && total === 0 && !tryPartial && (
            <div className={styles.emptyResults}>
              <h2>{archived ? 'No hay fichas archivadas que coincidan' : hasFilters ? 'No hay clientes que coincidan' : 'Todavía no hay clientes registrados'}</h2>
              {unmatchedDni && !archived ? (
                <>
                  <p>Agregá más dígitos o revisá el número completo antes de registrarlo.</p>
                  <Button onClick={() => setModal({ type: 'edit', initialDni: unmatchedDni })}>Registrar este DNI</Button>
                </>
              ) : hasFilters && <p>Revisá la búsqueda o probá con otros filtros.</p>}
            </div>
          )}
          {total > 0 && <ClientTable guests={resource.data.clientes} dni={filters.dni} onOpen={openGuest} />}
        </section>
      </div>
      {selectedGuest && (
        <ClientDetails
          guest={selectedGuest}
          notice={notice}
          onBack={() => setSelectedGuest(null)}
          onEdit={(guest, reload) => setModal({ type: 'edit', guest, reload })}
          onArchive={(guest, reload) => { action.clearError(); setModal({ type: 'archive', guest, reload }); }}
          onAssign={assignRoom}
        />
      )}
      {modal?.type === 'edit' && (
        <ClientEditor
          guest={modal.guest}
          initialDni={modal.initialDni}
          onClose={close}
          onSaved={saved}
          onConflict={refreshConflict}
          onOpenGuest={(guest) => { close(); openGuest(guest, newClientButton.current); }}
        />
      )}
      {modal?.type === 'assign' && (
        <Modal key="assign" title="¿Querés asignarle una habitación?" onClose={close}>
          <p>Guardaste a {modal.guest.nombre} {modal.guest.apellido} en Clientes.</p>
          <Actions>
            <Button onClick={close}>Ahora no</Button>
            <Button variant="primary" onClick={() => assignRoom(modal.guest)}>Asignar habitación</Button>
          </Actions>
        </Modal>
      )}
      {modal?.type === 'archive' && (
        <Modal title={modal.guest.archivado ? 'Restaurar cliente' : 'Archivar cliente'} onClose={close} busy={action.busy}>
          <Confirmation label={modal.guest.archivado ? 'Restaurar cliente' : 'Archivar cliente'} onCancel={close} onConfirm={changeArchive} busy={action.busy}>
            ¿{modal.guest.archivado ? 'Restaurar' : 'Archivar'} la ficha de {modal.guest.nombre} {modal.guest.apellido}? Se conservará el historial.
          </Confirmation>
          <Feedback error={action.error} />
        </Modal>
      )}
    </>
  );
}
