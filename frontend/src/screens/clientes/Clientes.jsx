import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import GuestForm from '../../components/GuestForm';
import { Actions, Button, Confirmation, Feedback, Field, Modal, PageHeading } from '../../components/UI';
import { formatDate } from '../../dates';
import { useAction } from '../../hooks/useAction';
import { useResource } from '../../hooks/useResource';
import ClientHistory from './ClientHistory';
import styles from './Clientes.module.css';

const fields = [
  ['dni', 'DNI'], ['nombre', 'Nombre o apellido'], ['telefono', 'Teléfono'], ['empresa', 'Empresa'],
];

function ClientEditor({ guest, onClose, onSaved }) {
  const rooms = useResource('/habitaciones/disponibles');
  const action = useAction();

  async function save(values) {
    if (await action.run(() => api.saveGuest(guest?.id, values))) {
      onSaved(guest ? 'Cliente actualizado.' : 'Cliente guardado.');
    }
  }

  return (
    <Modal title={guest ? 'Editar cliente' : 'Nuevo cliente'} onClose={onClose} busy={action.busy}>
      {rooms.loading && <Feedback>Cargando habitaciones…</Feedback>}
      {rooms.error && <><Feedback error={rooms.error} /><Button onClick={rooms.reload}>Reintentar</Button></>}
      {rooms.data && <GuestForm guest={guest} rooms={rooms.data} onSave={save} onCancel={onClose} busy={action.busy} />}
      <Feedback error={action.error} />
    </Modal>
  );
}

export default function Clientes() {
  const [filters, setFilters] = useState({});
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState('');
  const resource = useResource(`/clientes?${new URLSearchParams({ ...filters, page })}`);
  const action = useAction();
  const close = () => setModal(null);
  const searchTimer = useRef(null);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  function search(nextFilters) {
    clearTimeout(searchTimer.current);
    setFilters(nextFilters);
    setPage(1);
    setNotice('');
  }

  function scheduleSearch(event) {
    const next = Object.fromEntries(new FormData(event.currentTarget));
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => search(next), 300);
  }

  function saved(message) {
    close();
    setNotice(message);
    resource.reload();
  }

  async function removeClient() {
    if (await action.run(() => api.deleteGuest(modal.guest.id))) {
      if (page > 1 && resource.data?.clientes.length === 1) setPage(page - 1);
      saved('Cliente eliminado.');
    }
  }

  return (
    <>
      <PageHeading title="Clientes" description="Buscá clientes y consultá sus estadías en Hotel Karim.">
        <Button variant="primary" onClick={() => setModal({ type: 'edit' })}>Nuevo cliente</Button>
      </PageHeading>
      <form className={styles.filters} onInput={scheduleSearch} onSubmit={(event) => {
        event.preventDefault();
        search(Object.fromEntries(new FormData(event.currentTarget)));
      }} onReset={() => search({})}>
        {fields.map(([name, label]) => (
          <Field key={name} label={label}><input name={name} inputMode={name === 'dni' ? 'numeric' : undefined} /></Field>
        ))}
        <Actions><Button type="submit" variant="primary">Buscar</Button><Button type="reset">Limpiar</Button></Actions>
      </form>
      {resource.loading && <Feedback>Cargando clientes…</Feedback>}
      {resource.error && <Actions><Feedback error={resource.error} /><Button onClick={resource.reload}>Reintentar</Button></Actions>}
      {notice && <Feedback>{notice}</Feedback>}
      {resource.data && (
        <>
          <div className={styles.tableFrame}>
            <table>
              <thead><tr>{['DNI', 'Nombre', 'Teléfono', 'Empresa', 'Habitación', 'Desde', 'Hasta', 'Estado', 'Acciones'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>
                {resource.data.clientes.map((guest) => (
                  <tr key={guest.id}>
                    <td>{guest.dni || '—'}</td>
                    <th scope="row">{guest.nombre} {guest.apellido}</th>
                    <td>{guest.telefono || '—'}</td>
                    <td>{guest.empresa || '—'}</td>
                    <td>{guest.habitacion_numero ?? '—'}</td>
                    <td>{formatDate(guest.hospedaje_desde)}</td>
                    <td>{formatDate(guest.hospedaje_hasta)}</td>
                    <td>{guest.activo && guest.habitacion_id ? 'Hospedado' : 'Sin estadía activa'}</td>
                    <td>
                      <Actions>
                        <Button onClick={() => setModal({ type: 'history', guest })}>Historial</Button>
                        <Button onClick={() => setModal({ type: 'edit', guest })}>Editar</Button>
                        <Button variant="danger" onClick={() => { action.clearError(); setModal({ type: 'delete', guest }); }}>Eliminar</Button>
                      </Actions>
                    </td>
                  </tr>
                ))}
                {!resource.data.clientes.length && <tr><td colSpan={9}>No se encontraron clientes.</td></tr>}
              </tbody>
            </table>
          </div>
          <nav className={styles.pagination} aria-label="Páginas de clientes">
            <span>{resource.data.total} clientes{resource.data.pages > 0 && ` · Página ${page} de ${resource.data.pages}`}</span>
            <Actions>
              <Button onClick={() => setPage(page - 1)} disabled={page <= 1}>Anterior</Button>
              <Button onClick={() => setPage(page + 1)} disabled={page >= resource.data.pages}>Siguiente</Button>
            </Actions>
          </nav>
        </>
      )}
      {modal?.type === 'history' && <ClientHistory guest={modal.guest} onClose={close} />}
      {modal?.type === 'edit' && <ClientEditor guest={modal.guest} onClose={close} onSaved={saved} />}
      {modal?.type === 'delete' && (
        <Modal title="Eliminar cliente" onClose={close} busy={action.busy}>
          <Confirmation label="Eliminar cliente" onCancel={close} onConfirm={removeClient} busy={action.busy}>
            ¿Eliminar a {modal.guest.nombre} {modal.guest.apellido} y su historial de la base de datos?
          </Confirmation>
          <Feedback error={action.error} />
        </Modal>
      )}
    </>
  );
}
