import { useRef, useState } from 'react';
import { api } from '../../api/client';
import { Actions, Button, Feedback, Field, Modal } from '../../components/UI';
import { useAction } from '../../hooks/useAction';
import styles from './ContractCalendar.module.css';

export default function CompanyDirectory({ resource, onClose, onSaved }) {
  const action = useAction();
  const nameField = useRef(null);
  const [companyId, setCompanyId] = useState(null);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');

  function edit(company) {
    setCompanyId(company?.id ?? null);
    setName(company?.nombre ?? '');
    setNotice('');
    action.clearError();
    nameField.current?.focus();
  }

  async function save(event) {
    event.preventDefault();
    const saved = await action.run(() => api.saveCompany(companyId, name));
    if (!saved) return;
    setNotice(companyId === null ? `${saved.nombre} registrada.` : `Nombre actualizado a ${saved.nombre}.`);
    setCompanyId(null);
    setName('');
    onSaved();
  }

  return (
    <Modal title="Empresas" busy={action.busy} onClose={onClose}>
      <form className={styles.form} onSubmit={save}>
        <Field label={companyId === null ? 'Nombre de la nueva empresa' : 'Nuevo nombre de la empresa'}>
          <input ref={nameField} value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required autoFocus />
        </Field>
        <Actions>
          <Button type="submit" variant="primary" disabled={action.busy || !name.trim()}>
            {companyId === null ? 'Registrar empresa' : 'Guardar nombre'}
          </Button>
          {companyId !== null && <Button onClick={() => edit(null)} disabled={action.busy}>Cancelar edición</Button>}
        </Actions>
      </form>
      <Feedback error={action.error}>{notice}</Feedback>
      {resource.loading && <Feedback>Cargando empresas…</Feedback>}
      {resource.error && <Actions><Feedback error="No se pudieron consultar las empresas." /><Button onClick={resource.reload}>Reintentar</Button></Actions>}
      {resource.data?.length > 0 && (
        <ul className={styles.periods} aria-label="Empresas registradas">
          {resource.data.map((company) => (
            <li key={company.id} className={styles.period}>
              <strong dir="auto" className={styles.periodDetail}>{company.nombre}</strong>
              <Button disabled={action.busy} onClick={() => edit(company)} aria-label={`Editar empresa ${company.nombre}`}>Editar</Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
