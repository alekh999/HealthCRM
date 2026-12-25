(() => {
  const api = window.HealthCRMAPI;
  if (!api) {
    console.error('HealthCRM API client did not load.');
    return;
  }

  const $ = (selector) => document.querySelector(selector);
  const moneyINR = (amount) => new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 2
  }).format(Number(amount) || 0);

  function showStatus(selector, message, isError = false) {
    const el = $(selector);
    if (!el) return;
    el.textContent = message;
    ['text-red-600', 'dark:text-red-400'].forEach((name) => el.classList.toggle(name, isError));
    ['text-green-700', 'dark:text-green-400'].forEach((name) => el.classList.toggle(name, !isError));
  }

  function setButtonBusy(button, busy, busyText = 'Please wait…') {
    if (!button) return;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.textContent = busyText;
      button.disabled = true;
      button.classList.add('opacity-60', 'cursor-not-allowed');
    } else {
      button.textContent = button.dataset.originalText || button.textContent;
      button.disabled = false;
      button.classList.remove('opacity-60', 'cursor-not-allowed');
    }
  }

  function addCell(row, value, className = 'p-3 text-gray-700 dark:text-gray-300') {
    const cell = document.createElement('td');
    cell.className = className;
    cell.textContent = value === null || value === undefined ? '' : String(value);
    row.appendChild(cell);
    return cell;
  }

  const statusColours = {
    Requested: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
    Pending: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
    Confirmed: 'bg-blue-100 text-blue-800 dark:bg-blue-800 dark:text-blue-100',
    Completed: 'bg-green-100 text-green-900 dark:bg-green-900/50 dark:text-green-200',
    Paid: 'bg-green-100 text-green-900 dark:bg-green-900/50 dark:text-green-200',
    Active: 'bg-green-100 text-green-900 dark:bg-green-900/50 dark:text-green-200'
  };
  function statusPill(status) {
    const pill = document.createElement('span');
    pill.className = 'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium ' + (statusColours[status] || 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200');
    pill.textContent = status;
    return pill;
  }

  // Patients: database-backed patient listing, search, create, edit and delete.
  const patientBody = $('#patient-table-body');
  const patientStatus = $('#patient-status');
  const patientSearch = $('#patient-search');
  const addPatientForm = $('#add-patient-form');
  const editPatientForm = $('#edit-patient-form');
  const addPatientModal = $('#add-patient-modal');
  const editPatientModal = $('#edit-patient-modal');
  const deleteConfirmModal = $('#delete-confirm-modal');
  let patients = [];
  let patientToDelete = null;

  function setModalOpen(modal, open) {
    if (open) window.HealthCRMUI.openModal(modal); else window.HealthCRMUI.closeModal(modal);
  }

  function closeModal(modal) {
    setModalOpen(modal, false);
  }

  function patientActionButton(label, className, action, id) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.className = 'btn-row ' + className;
    button.dataset.patientAction = action;
    button.dataset.patientId = id;
    return button;
  }

  function renderPatients() {
    if (!patientBody) return;
    patientBody.replaceChildren();
    if (!patients.length) {
      const row = document.createElement('tr');
      const cell = addCell(row, 'No patient records found.', 'p-4 text-center text-gray-500');
      cell.colSpan = 6;
      patientBody.appendChild(row);
      return;
    }
    patients.forEach((patient) => {
      const row = document.createElement('tr');
      row.className = 'border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50';
      row.dataset.patientId = patient.id;
      row.dataset.patientName = patient.fullName;
      addCell(row, patient.patientNumber);
      addCell(row, patient.fullName, 'p-3 text-gray-900 dark:text-gray-100 font-medium');
      addCell(row, patient.dateOfBirth);
      addCell(row, patient.gender);
      addCell(row, patient.contact);
      const actions = document.createElement('td');
      actions.className = 'p-3 flex flex-wrap gap-2';
      actions.appendChild(patientActionButton('View', 'text-blue-700 bg-blue-50 hover:bg-blue-100 dark:bg-blue-800 dark:text-blue-100 dark:hover:bg-blue-700', 'view', patient.id));
      if (['Administrator', 'Staff'].includes(window.__healthcrmUser?.role)) {
        actions.appendChild(patientActionButton('Edit', 'text-gray-700 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600', 'edit', patient.id));
      }
      if (window.__healthcrmUser?.role === 'Administrator') {
        actions.appendChild(patientActionButton('Delete', 'text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-900/40', 'delete', patient.id));
      }
      row.appendChild(actions);
      patientBody.appendChild(row);
    });
  }

  async function loadPatients(query = '') {
    if (!api.token || !patientBody) return;
    try {
      if (patientStatus) patientStatus.textContent = 'Loading patient records…';
      const data = await api.get('/api/patients' + (query ? '?q=' + encodeURIComponent(query) : ''));
      patients = data.patients || [];
      renderPatients();
      if (patientStatus) patientStatus.textContent = patients.length + (patients.length === 1 ? ' patient' : ' patients');
    } catch (error) {
      if (patientStatus) {
        patientStatus.textContent = error.message;
        patientStatus.classList.add('text-red-600');
      }
    }
  }

  patientSearch?.addEventListener('input', () => {
    const query = patientSearch.value.trim();
    clearTimeout(patientSearch._debounce);
    patientSearch._debounce = setTimeout(() => loadPatients(query), 250);
  });

  patientBody?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-patient-action]');
    if (!button) return;
    const patient = patients.find((item) => item.id === button.dataset.patientId);
    if (!patient) return;
    const action = button.dataset.patientAction;
    if (action === 'view') {
      $('#patient-view-modal-title').textContent = patient.fullName;
      $('#patient-view-details').replaceChildren(...[
        ['Patient ID', patient.patientNumber],
        ['Date of birth', patient.dateOfBirth],
        ['Gender', patient.gender],
        ['Contact', patient.contact],
        ['Address', patient.address || 'Not provided'],
        ['Medical history', patient.medicalHistory || 'Not provided']
      ].map(([label, value]) => {
        const row = document.createElement('div');
        row.className = 'grid grid-cols-3 gap-4 py-3';
        const term = document.createElement('dt');
        term.className = 'text-gray-600 dark:text-gray-400';
        term.textContent = label;
        const detail = document.createElement('dd');
        detail.className = 'col-span-2 whitespace-pre-wrap break-words font-medium text-gray-900 dark:text-gray-100';
        detail.textContent = value;
        row.append(term, detail);
        return row;
      }));
      setModalOpen($('#patient-view-modal'), true);
      return;
    }
    if (action === 'delete') {
      patientToDelete = patient;
      $('#delete-confirm-message').textContent = 'The record for ' + patient.fullName + ' (' + patient.patientNumber + ') will be removed.';
      setModalOpen(deleteConfirmModal, true);
      return;
    }
    if (action === 'edit') {
      $('#edit-patient-id').value = patient.id;
      $('#edit-m-name').value = patient.fullName;
      $('#edit-m-dob').value = patient.dateOfBirth;
      $('#edit-m-contact').value = patient.contact;
      if ($('#edit-m-gender')) $('#edit-m-gender').value = patient.gender;
      if ($('#edit-m-address')) $('#edit-m-address').value = patient.address || '';
      if ($('#edit-m-medicalHistory')) $('#edit-m-medicalHistory').value = patient.medicalHistory || '';
      $('#edit-modal-title').textContent = 'Edit Patient: ' + patient.fullName;
      setModalOpen(editPatientModal, true);
    }
  });

  $('#confirm-delete-button')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (!patientToDelete) return;
    setButtonBusy(button, true, 'Deleting…');
    try {
      await api.remove('/api/patients/' + encodeURIComponent(patientToDelete.id));
      window.HealthCRMUI.showToast('Patient record deleted.');
      await Promise.all([loadPatients(patientSearch?.value.trim() || ''), loadDashboard()]);
    } catch (error) {
      window.HealthCRMUI.showToast(error.message, true);
    } finally {
      patientToDelete = null;
      setButtonBusy(button, false);
      closeModal(deleteConfirmModal);
    }
  });

  function formValue(form, name) {
    return String(new FormData(form).get(name) || '').trim();
  }

  addPatientForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = addPatientForm.querySelector('button[type="submit"]');
    setButtonBusy(submit, true, 'Saving…');
    try {
      const body = {
        fullName: formValue(addPatientForm, 'name'),
        dateOfBirth: formValue(addPatientForm, 'dob'),
        gender: formValue(addPatientForm, 'gender'),
        contact: formValue(addPatientForm, 'contact'),
        address: formValue(addPatientForm, 'address'),
        medicalHistory: formValue(addPatientForm, 'medicalHistory'),
        insuranceProvider: formValue(addPatientForm, 'insuranceProvider'),
        insurancePolicyId: formValue(addPatientForm, 'insurancePolicyId')
      };
      await api.post('/api/patients', body);
      addPatientForm.reset();
      closeModal(addPatientModal);
      await Promise.all([loadPatients(patientSearch?.value.trim() || ''), loadDashboard()]);
      showStatus('#patient-status', 'Patient saved to the clinic database.');
    } catch (error) {
      showStatus('#patient-status', error.message, true);
    } finally {
      setButtonBusy(submit, false);
    }
  });

  editPatientForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = editPatientForm.querySelector('button[type="submit"]');
    setButtonBusy(submit, true, 'Saving…');
    try {
      const id = $('#edit-patient-id').value;
      const body = {
        fullName: $('#edit-m-name').value.trim(),
        dateOfBirth: $('#edit-m-dob').value,
        contact: $('#edit-m-contact').value.trim()
      };
      if ($('#edit-m-gender')) body.gender = $('#edit-m-gender').value;
      if ($('#edit-m-address')) body.address = $('#edit-m-address').value.trim();
      if ($('#edit-m-medicalHistory')) body.medicalHistory = $('#edit-m-medicalHistory').value.trim();
      await api.patch('/api/patients/' + encodeURIComponent(id), body);
      closeModal(editPatientModal);
      await Promise.all([loadPatients(patientSearch?.value.trim() || ''), loadDashboard()]);
      showStatus('#patient-status', 'Patient record updated.');
    } catch (error) {
      showStatus('#patient-status', error.message, true);
    } finally {
      setButtonBusy(submit, false);
    }
  });

  // Invoices: fully persisted in PostgreSQL, with INR only.
  const invoiceBody = $('#invoice-table-body');
  let invoices = [];
  function renderInvoices() {
    if (!invoiceBody) return;
    invoiceBody.replaceChildren();
    let total = 0, paid = 0, pending = 0;
    invoices.forEach((invoice) => {
      const amount = Number(invoice.amount) || 0;
      total += amount;
      if (invoice.status === 'Paid') paid += amount; else pending += amount;
      const row = document.createElement('tr');
      addCell(row, invoice.invoiceNumber);
      addCell(row, invoice.patient);
      addCell(row, invoice.service);
      addCell(row, new Date(invoice.createdAt).toLocaleDateString('en-IN'));
      addCell(row, moneyINR(amount), 'p-3 text-right font-medium text-gray-700 dark:text-gray-300');
      addCell(row, '').appendChild(statusPill(invoice.status));
      const action = document.createElement('td');
      action.className = 'p-3';
      if (invoice.status !== 'Paid') {
        const paidButton = document.createElement('button');
        paidButton.type = 'button';
        paidButton.textContent = 'Mark paid';
        paidButton.className = 'btn-row whitespace-nowrap bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-800 dark:text-blue-100 dark:hover:bg-blue-700';
        paidButton.dataset.invoiceId = invoice.id;
        paidButton.dataset.invoiceAction = 'paid';
        action.appendChild(paidButton);
      } else {
        action.textContent = '—';
      }
      row.appendChild(action);
      invoiceBody.appendChild(row);
    });
    if (!invoices.length) {
      const row = document.createElement('tr');
      const cell = addCell(row, 'No invoices recorded yet.', 'p-4 text-center text-gray-500');
      cell.colSpan = 7;
      invoiceBody.appendChild(row);
    }
    if ($('#billing-total')) $('#billing-total').textContent = moneyINR(total);
    if ($('#billing-paid')) $('#billing-paid').textContent = moneyINR(paid);
    if ($('#billing-pending')) $('#billing-pending').textContent = moneyINR(pending);
  }

  async function loadInvoices() {
    if (!api.token || !invoiceBody) return;
    try {
      const data = await api.get('/api/invoices');
      invoices = data.invoices || [];
      renderInvoices();
    } catch (error) {
      showStatus('#invoice-status', error.message, true);
    }
  }

  $('#invoice-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    setButtonBusy(button, true, 'Saving…');
    try {
      await api.post('/api/invoices', {
        patient: $('#invoice-patient').value.trim(),
        service: $('#invoice-service').value.trim(),
        amount: Number($('#invoice-amount').value)
      });
      form.reset();
      showStatus('#invoice-status', 'Invoice saved to the clinic database in INR.');
      await Promise.all([loadInvoices(), loadDashboard()]);
    } catch (error) {
      showStatus('#invoice-status', error.message, true);
    } finally {
      setButtonBusy(button, false);
    }
  });

  invoiceBody?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-invoice-action="paid"]');
    if (!button) return;
    setButtonBusy(button, true, 'Updating…');
    try {
      await api.patch('/api/invoices/' + encodeURIComponent(button.dataset.invoiceId) + '/status', { status: 'Paid' });
      await Promise.all([loadInvoices(), loadDashboard()]);
    } catch (error) {
      showStatus('#invoice-status', error.message, true);
      setButtonBusy(button, false);
    }
  });

  // Department and doctor directory for appointment requests. Names are fictional demo entries.
  const appointmentDirectory = {
  "General Medicine": [
    "Dr. Aarav Mehta",
    "Dr. Nisha Kulkarni"
  ],
  "Cardiology": [
    "Dr. Vivaan Kapoor",
    "Dr. Meera Sethi"
  ],
  "Cardiothoracic Surgery": [
    "Dr. Raghav Menon",
    "Dr. Kavya Rao"
  ],
  "Neurology": [
    "Dr. Ishaan Malhotra",
    "Dr. Tanvi Desai"
  ],
  "Neurosurgery": [
    "Dr. Arjun Bhatia"
  ],
  "Orthopaedics & Joint Replacement": [
    "Dr. Kabir Chawla",
    "Dr. Ritu Sharma"
  ],
  "Paediatrics": [
    "Dr. Advait Joshi",
    "Dr. Myra Nair"
  ],
  "Neonatology": [
    "Dr. Reyansh Gupta"
  ],
  "Obstetrics & Gynaecology": [
    "Dr. Ananya Iyer",
    "Dr. Saanvi Mishra"
  ],
  "Fertility & Reproductive Medicine": [
    "Dr. Kiara Shah"
  ],
  "Dermatology": [
    "Dr. Aditi Khanna",
    "Dr. Vihaan Roy"
  ],
  "Psychiatry": [
    "Dr. Dhruv Sen",
    "Dr. Ira Mukherjee"
  ],
  "Psychology & Counselling": [
    "Dr. Tara Bose"
  ],
  "ENT (Otolaryngology)": [
    "Dr. Neel Agarwal",
    "Dr. Pooja Pillai"
  ],
  "Ophthalmology": [
    "Dr. Samar Khurana",
    "Dr. Diya Thomas"
  ],
  "Dental & Maxillofacial Surgery": [
    "Dr. Yash Patel",
    "Dr. Rhea Fernandes"
  ],
  "Gastroenterology": [
    "Dr. Manav Sinha",
    "Dr. Siya Reddy"
  ],
  "Hepatology": [
    "Dr. Kunal Bansal"
  ],
  "Nephrology": [
    "Dr. Atharv Jain",
    "Dr. Mahi Verma"
  ],
  "Urology": [
    "Dr. Parth Deshmukh",
    "Dr. Esha Kapoor"
  ],
  "Pulmonology & Respiratory Medicine": [
    "Dr. Om Prakash",
    "Dr. Anika Dutta"
  ],
  "Endocrinology & Diabetes": [
    "Dr. Harsh Vardhan",
    "Dr. Navya Rao"
  ],
  "Medical Oncology": [
    "Dr. Siddharth Bose",
    "Dr. Vanya Khare"
  ],
  "Surgical Oncology": [
    "Dr. Rudra Nambiar"
  ],
  "Hematology": [
    "Dr. Prisha Ghosh"
  ],
  "Rheumatology": [
    "Dr. Aditya Menon"
  ],
  "Infectious Diseases": [
    "Dr. Zoya Khan"
  ],
  "General & Laparoscopic Surgery": [
    "Dr. Keshav Tripathi",
    "Dr. Simran Kaur"
  ],
  "Vascular Surgery": [
    "Dr. Nikhil Bedi"
  ],
  "Plastic & Reconstructive Surgery": [
    "Dr. Aarohi Sood"
  ],
  "Burns & Wound Care": [
    "Dr. Madhav Tiwari"
  ],
  "Emergency Medicine": [
    "Dr. Shaurya Kulkarni",
    "Dr. Isha Chatterjee"
  ],
  "Critical Care & Intensive Care": [
    "Dr. Veer Pratap"
  ],
  "Anaesthesiology & Pain Medicine": [
    "Dr. Rohan D'Souza"
  ],
  "Radiology & Imaging": [
    "Dr. Pranav Saxena",
    "Dr. Muskaan Ali"
  ],
  "Pathology & Laboratory Medicine": [
    "Dr. Ekansh Dubey",
    "Dr. Sneha Rangan"
  ],
  "Physiotherapy & Rehabilitation": [
    "Dr. Lakshya Arora",
    "Dr. Pari Malhotra"
  ],
  "Nutrition & Dietetics": [
    "Dr. Riddhi Shah"
  ],
  "Speech & Swallowing Therapy": [
    "Dr. Ayaan Fernandes"
  ],
  "Audiology": [
    "Dr. Kriti Anand"
  ],
  "Occupational Therapy": [
    "Dr. Samarjeet Kaur"
  ],
  "Sleep Medicine": [
    "Dr. Naman Choudhary"
  ],
  "Palliative Care": [
    "Dr. Amrita Sen"
  ]
};
  const departmentSelect = $('#appointment-department');
  const doctorSelect = $('#appointment-doctor');
  if (departmentSelect && doctorSelect) {
    Object.keys(appointmentDirectory).sort((a, b) => a.localeCompare(b)).forEach((department) => {
      const option = document.createElement('option');
      option.value = department;
      option.textContent = department;
      departmentSelect.appendChild(option);
    });
    departmentSelect.addEventListener('change', () => {
      doctorSelect.replaceChildren();
      const doctors = appointmentDirectory[departmentSelect.value] || [];
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = doctors.length ? 'Select a doctor' : 'Select a department first';
      doctorSelect.appendChild(placeholder);
      doctors.forEach((doctor) => {
        const option = document.createElement('option');
        option.value = doctor;
        option.textContent = doctor;
        doctorSelect.appendChild(option);
      });
      doctorSelect.disabled = doctors.length === 0;
    });
  }

  // Public patient appointment request form (no staff login required).
  const publicBookingToggle = $('#public-booking-toggle');
  const publicBookingPanel = $('#public-booking-panel');
  publicBookingToggle?.addEventListener('click', () => {
    publicBookingPanel?.classList.toggle('hidden');
    if (publicBookingPanel && !publicBookingPanel.classList.contains('hidden')) {
      publicBookingPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
  const publicDepartment = $('#public-appointment-department');
  const publicDoctor = $('#public-appointment-doctor');
  if (publicDepartment && publicDoctor) {
    Object.keys(appointmentDirectory).sort((a, b) => a.localeCompare(b)).forEach((department) => {
      const option = document.createElement('option');
      option.value = department;
      option.textContent = department;
      publicDepartment.appendChild(option);
    });
    publicDepartment.addEventListener('change', () => {
      publicDoctor.replaceChildren();
      const doctors = appointmentDirectory[publicDepartment.value] || [];
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = doctors.length ? 'Select a doctor' : 'Select a department first';
      publicDoctor.appendChild(placeholder);
      doctors.forEach((doctor) => {
        const option = document.createElement('option');
        option.value = doctor;
        option.textContent = doctor;
        publicDoctor.appendChild(option);
      });
      publicDoctor.disabled = doctors.length === 0;
    });
  }
  const publicDate = $('#public-appointment-date');
  if (publicDate) {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    publicDate.min = now.toISOString().slice(0, 16);
  }
  $('#public-appointment-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $('#public-appointment-submit');
    const status = $('#public-appointment-status');
    const say = (message, error = false) => {
      status.textContent = message;
      status.classList.toggle('text-red-600', error);
      status.classList.toggle('text-green-700', !error);
    };
    button.disabled = true;
    button.textContent = 'Submitting…';
    try {
      const when = new Date(publicDate.value);
      if (!publicDate.value || Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        throw new Error('Please choose a future date and time.');
      }
      const result = await api.post('/api/public/appointments', {
        patient: $('#public-appointment-patient').value.trim(),
        phone: $('#public-appointment-phone').value.trim(),
        doctor: publicDoctor.value,
        department: publicDepartment.value,
        scheduledAt: when.toISOString(),
        reason: $('#public-appointment-reason').value.trim(),
        website: $('#public-appointment-website').value
      });
      form.reset();
      publicDoctor.replaceChildren(new Option('Select a department first', ''));
      publicDoctor.disabled = true;
      say('Request received! Your reference number is ' + result.reference + '. Clinic reception will contact you to confirm the appointment.');
    } catch (error) {
      say(error.message || 'Unable to submit your request. Please try again.', true);
    } finally {
      button.disabled = false;
      button.textContent = 'Send appointment request';
    }
  });

  // Appointments: database-backed request and status tracking.
  const appointmentBody = $('#appointment-table-body');
  let appointments = [];
  function renderAppointments() {
    if (!appointmentBody) return;
    appointmentBody.replaceChildren();
    if (!appointments.length) {
      const row = document.createElement('tr');
      const cell = addCell(row, 'No appointment requests recorded yet.', 'p-4 text-center text-gray-500');
      cell.colSpan = 7;
      appointmentBody.appendChild(row);
      return;
    }
    appointments.forEach((item) => {
      const row = document.createElement('tr');
      addCell(row, item.patient);
      addCell(row, item.contact || '—');
      addCell(row, item.doctor);
      addCell(row, item.department);
      addCell(row, new Date(item.scheduledAt).toLocaleString('en-IN'));
      addCell(row, '').appendChild(statusPill(item.status));
      const action = document.createElement('td');
      action.className = 'p-3';
      const nextStatus = item.status === 'Requested' ? 'Confirmed' : item.status === 'Confirmed' ? 'Completed' : null;
      if (nextStatus && ['Administrator','Doctor','Staff'].includes(window.__healthcrmUser?.role)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = nextStatus === 'Confirmed' ? 'Confirm' : 'Mark completed';
        button.className = 'btn-row whitespace-nowrap bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-800 dark:text-blue-100 dark:hover:bg-blue-700';
        button.dataset.appointmentId = item.id;
        button.dataset.appointmentStatus = nextStatus;
        action.appendChild(button);
      } else {
        action.textContent = '—';
      }
      row.appendChild(action);
      appointmentBody.appendChild(row);
    });
  }
  async function loadAppointments() {
    if (!api.token || !appointmentBody) return;
    try {
      const data = await api.get('/api/appointments');
      appointments = data.appointments || [];
      renderAppointments();
    } catch (error) {
      const row = document.createElement('tr');
      const cell = addCell(row, error.message, 'p-4 text-red-600');
      cell.colSpan = 7;
      appointmentBody.replaceChildren(row);
    }
  }
  $('#appointment-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    setButtonBusy(button, true, 'Saving…');
    try {
      const localDate = $('#appointment-date').value;
      await api.post('/api/appointments', {
        patient: $('#appointment-patient').value.trim(),
        doctor: $('#appointment-doctor').value.trim(),
        department: $('#appointment-department').value.trim(),
        scheduledAt: new Date(localDate).toISOString(),
        reason: $('#appointment-reason').value.trim()
      });
      form.reset();
      showStatus('#appointment-status-message', 'Appointment request saved. Confirm the slot with reception.');
      await Promise.all([loadAppointments(), loadDashboard()]);
    } catch (error) {
      showStatus('#appointment-status-message', error.message, true);
    } finally {
      setButtonBusy(button, false);
    }
  });
  appointmentBody?.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-appointment-id]');
    if (!button) return;
    try {
      await api.patch('/api/appointments/' + encodeURIComponent(button.dataset.appointmentId) + '/status', {
        status: button.dataset.appointmentStatus
      });
      await Promise.all([loadAppointments(), loadDashboard()]);
    } catch (error) {
      window.HealthCRMUI.showToast(error.message, true);
    }
  });

  // Admin user creation.
  const createUserForm = $('#create-user-form');
  createUserForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    setButtonBusy(button, true, 'Creating…');
    try {
      await api.post('/api/users', {
        username: $('#new-user-username').value.trim().toLowerCase(),
        name: $('#new-user-name').value.trim(),
        role: $('#new-user-role').value,
        password: $('#new-user-password').value
      });
      form.reset();
      showStatus('#create-user-status', 'Account created.');
      await window.HealthCRMAPI.get('/api/users').then((data) => renderUsers(data.users || []));
    } catch (error) {
      showStatus('#create-user-status', error.message, true);
    } finally {
      setButtonBusy(button, false);
    }
  });

  function renderUsers(users) {
    const body = $('#user-table-body');
    if (!body) return;
    body.replaceChildren();
    users.forEach((user) => {
      const row = document.createElement('tr');
      row.className = 'border-t dark:border-gray-700';
      [user.username, user.name, user.role].forEach((value) => addCell(row, value));
      addCell(row, '').appendChild(statusPill(user.active ? 'Active' : 'Inactive'));
      body.appendChild(row);
    });
  }

  // Secure internal staff messaging.
  const internalMessageForm = $('#internal-message-form');
  const internalMessageList = $('#messages-list');
  const messageRecipient = $('#message-recipient');
  let messageFolder = 'inbox';
  let staffRecipients = [];

  async function loadMessageRecipients() {
    if (!api.token || !messageRecipient) return;
    try {
      const data = await api.get('/api/messages/recipients');
      staffRecipients = data.recipients || [];
      messageRecipient.replaceChildren(new Option('Choose a staff member', ''));
      staffRecipients.forEach((user) => {
        const option = new Option(user.name + ' · ' + user.role, user.id);
        messageRecipient.appendChild(option);
      });
      if (!staffRecipients.length) messageRecipient.replaceChildren(new Option('No other active staff accounts', ''));
    } catch (error) {
      messageRecipient.replaceChildren(new Option('Could not load staff list', ''));
      showStatus('#messages-status', error.message, true);
    }
  }

  function renderInternalMessages(messages) {
    if (!internalMessageList) return;
    internalMessageList.replaceChildren();
    if (!messages.length) {
      const empty = document.createElement('p');
      empty.className = 'text-sm text-gray-500 dark:text-gray-400';
      empty.textContent = messageFolder === 'inbox' ? 'Your inbox is empty.' : 'You have not sent any messages yet.';
      internalMessageList.appendChild(empty);
      return;
    }
    messages.forEach((message) => {
      const card = document.createElement('article');
      card.className = 'rounded-lg border border-gray-200 dark:border-gray-700 p-4 space-y-2';
      const top = document.createElement('div');
      top.className = 'flex flex-wrap items-start justify-between gap-2';
      const title = document.createElement('h3');
      title.className = 'font-semibold text-gray-800 dark:text-gray-100';
      title.textContent = message.subject;
      const date = document.createElement('time');
      date.className = 'text-xs text-gray-500';
      const parsed = new Date(message.createdAt);
      date.textContent = Number.isNaN(parsed.getTime()) ? '' : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
      top.append(title, date);
      const meta = document.createElement('p');
      meta.className = 'text-xs text-gray-500 dark:text-gray-400';
      meta.textContent = messageFolder === 'inbox' ? 'From: ' + message.sender : 'To: ' + message.recipient;
      const body = document.createElement('p');
      body.className = 'text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words';
      body.textContent = message.body;
      card.append(top, meta, body);
      if (messageFolder === 'inbox' && !message.readAt) {
        const readButton = document.createElement('button');
        readButton.type = 'button';
        readButton.className = 'text-xs text-blue-700 dark:text-blue-300 hover:underline';
        readButton.textContent = 'Mark as read';
        readButton.addEventListener('click', async () => {
          readButton.disabled = true;
          try { await api.patch('/api/messages/' + encodeURIComponent(message.id) + '/read', {}); await loadInternalMessages(); }
          catch (error) { showStatus('#messages-status', error.message, true); readButton.disabled = false; }
        });
        card.appendChild(readButton);
      } else if (messageFolder === 'inbox') {
        const read = document.createElement('p');
        read.className = 'text-xs text-green-700 dark:text-green-400';
        read.textContent = 'Read';
        card.appendChild(read);
      }
      internalMessageList.appendChild(card);
    });
  }

  async function loadInternalMessages() {
    if (!api.token || !internalMessageList) return;
    internalMessageList.replaceChildren();
    const loading = document.createElement('p');
    loading.className = 'text-sm text-gray-500';
    loading.textContent = 'Loading secure messages…';
    internalMessageList.appendChild(loading);
    try {
      const data = await api.get('/api/messages?folder=' + messageFolder);
      renderInternalMessages(data.messages || []);
      showStatus('#messages-status', (data.messages || []).length + ' message(s) loaded securely.');
    } catch (error) {
      internalMessageList.replaceChildren();
      const problem = document.createElement('p');
      problem.className = 'text-sm text-red-600';
      problem.textContent = error.message;
      internalMessageList.appendChild(problem);
      showStatus('#messages-status', error.message, true);
    }
  }

  internalMessageForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $('#message-send-button');
    setButtonBusy(button, true, 'Sending…');
    try {
      await api.post('/api/messages', {
        recipientId: messageRecipient.value,
        subject: $('#message-subject').value.trim(),
        body: $('#message-body').value.trim()
      });
      internalMessageForm.reset();
      showStatus('#messages-status', 'Message sent and encrypted for storage.');
      messageFolder = 'sent';
      setMessageTabStyles();
      await loadInternalMessages();
    } catch (error) {
      showStatus('#messages-status', error.message, true);
    } finally { setButtonBusy(button, false); }
  });

  function setMessageTabStyles() {
    const inbox = $('#messages-inbox-tab');
    const sent = $('#messages-sent-tab');
    inbox?.classList.toggle('!bg-blue-600', messageFolder === 'inbox');
    inbox?.classList.toggle('!text-white', messageFolder === 'inbox');
    sent?.classList.toggle('!bg-blue-600', messageFolder === 'sent');
    sent?.classList.toggle('!text-white', messageFolder === 'sent');
  }
  $('#messages-inbox-tab')?.addEventListener('click', () => { messageFolder = 'inbox'; setMessageTabStyles(); loadInternalMessages(); });
  $('#messages-sent-tab')?.addEventListener('click', () => { messageFolder = 'sent'; setMessageTabStyles(); loadInternalMessages(); });
  $('#messages-refresh')?.addEventListener('click', () => { loadMessageRecipients(); loadInternalMessages(); });

  // AI assistant: messages are sent to the backend; the browser never sees the API key.
  async function sendAssistantQuestion(input, messagesElement, submitButton) {
    const question = String(input?.value || '').trim();
    if (!question || !messagesElement) return;
    const userBubble = document.createElement('div');
    userBubble.className = 'flex justify-end';
    const userText = document.createElement('div');
    userText.className = 'max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap bg-blue-600 text-white';
    userText.textContent = question;
    userBubble.appendChild(userText);
    messagesElement.appendChild(userBubble);
    messagesElement.scrollTop = messagesElement.scrollHeight;
    input.value = '';
    setButtonBusy(submitButton, true, 'Thinking…');
    try {
      const data = await api.post('/api/assistant/chat', { message: question });
      const wrapper = document.createElement('div');
      wrapper.className = 'flex justify-start';
      const bubble = document.createElement('div');
      bubble.className = 'max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700';
      bubble.textContent = data.reply;
      wrapper.appendChild(bubble);
      messagesElement.appendChild(wrapper);
    } catch (error) {
      const wrapper = document.createElement('div');
      wrapper.className = 'text-sm text-red-600';
      wrapper.textContent = error.message;
      messagesElement.appendChild(wrapper);
    } finally {
      setButtonBusy(submitButton, false);
      messagesElement.scrollTop = messagesElement.scrollHeight;
    }
  }

  const customerChat = $('#assistant-form');
  const customerInput = $('#assistant-input');
  const customerMessages = $('#assistant-messages');
  customerChat?.addEventListener('submit', (event) => {
    event.preventDefault();
    sendAssistantQuestion(customerInput, customerMessages, customerChat.querySelector('button[type="submit"]'));
  });
  document.querySelectorAll('[data-chat-question]').forEach((button) => {
    button.addEventListener('click', () => {
      if (customerInput) customerInput.value = button.dataset.chatQuestion || '';
      sendAssistantQuestion(customerInput, customerMessages, customerChat?.querySelector('button[type="submit"]'));
    });
  });
  if (customerMessages && !customerMessages.childElementCount) {
    const intro = document.createElement('div');
    intro.className = 'text-sm text-gray-600 dark:text-gray-300';
    intro.textContent = 'Welcome to Jabalpur Clinic Support. Ask about appointments, services, billing or portal usage. Do not share patient details or medical information.';
    customerMessages.appendChild(intro);
  }

  // Public FAQ assistant available even before staff login.
  const publicToggle = $('#public-assistant-toggle');
  const publicPanel = $('#public-assistant-panel');
  const publicForm = $('#public-assistant-form');
  const publicInput = $('#public-assistant-input');
  const publicMessages = $('#public-assistant-messages');
  publicToggle?.addEventListener('click', () => publicPanel?.classList.toggle('hidden'));
  publicForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    sendAssistantQuestion(publicInput, publicMessages, publicForm.querySelector('button[type="submit"]'));
  });
  if (publicMessages) {
    const intro = document.createElement('div');
    intro.className = 'text-sm text-gray-600';
    intro.textContent = 'Hello! Ask a general question about appointments, billing or clinic portal help.';
    publicMessages.appendChild(intro);
  }

  // AI report summary: explicit de-identification and authorisation confirmation required.
  const reportInput = $('#report-input');
  const reportFile = $('#report-file');
  const reportSummary = $('#report-summary');
  const reportSummaryCard = $('#report-summary-card');
  const reportStatus = $('#report-summary-status');
  const reportConsent = $('#report-consent');
  $('#summarize-report-button')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (!reportConsent?.checked) {
      showStatus('#report-summary-status', 'Confirm de-identification and clinic authorisation before submitting.', true);
      return;
    }
    const text = reportInput?.value.trim() || '';
    if (text.length < 30) {
      showStatus('#report-summary-status', 'Paste a report of at least 30 characters.', true);
      return;
    }
    setButtonBusy(button, true, 'Generating summary…');
    try {
      const data = await api.post('/api/reports/summarize', {
        report: text,
        deidentifiedAndAuthorized: true
      });
      reportSummary.textContent = data.summary + '\n\n' + data.disclaimer;
      reportSummaryCard.classList.remove('hidden');
      showStatus('#report-summary-status', 'AI draft ready. Verify it against the original report.');
    } catch (error) {
      showStatus('#report-summary-status', error.message, true);
    } finally {
      setButtonBusy(button, false);
    }
  });
  reportFile?.addEventListener('change', () => {
    const file = reportFile.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      showStatus('#report-summary-status', 'Text file too large. Maximum size is 1 MB.', true);
      reportFile.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (reportInput) reportInput.value = String(reader.result || ''); };
    reader.onerror = () => showStatus('#report-summary-status', 'Could not read this file.', true);
    reader.readAsText(file);
  });
  $('#clear-report-button')?.addEventListener('click', () => {
    if (reportInput) reportInput.value = '';
    if (reportFile) reportFile.value = '';
    if (reportSummary) reportSummary.textContent = '';
    if (reportSummaryCard) reportSummaryCard.classList.add('hidden');
    if (reportConsent) reportConsent.checked = false;
    showStatus('#report-summary-status', '');
  });

  // Dashboard KPIs and upcoming list are always calculated from live database records.
  async function loadDashboard() {
    if (!api.token) return;
    const status = $('#dashboard-status');
    const setText = (selector, value) => { const el = $(selector); if (el) el.textContent = String(value); };
    try {
      const now = new Date();
      const inIndia = (options) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...options }).format(now);
      const hour = Number(inIndia({ hour: 'numeric', hourCycle: 'h23' }));
      setText('#dashboard-greeting', 'Good ' + (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening') + ', ' + (window.__healthcrmUser?.name || 'there'));
      setText('#dashboard-date', inIndia({ weekday: 'long', day: 'numeric', month: 'long' }));
      if (status) {
        status.textContent = 'Refreshing clinic figures…';
        status.classList.remove('text-red-300');
      }
      const data = await api.get('/api/dashboard/summary');
      const summary = data.summary || {};
      setText('#dashboard-total-patients', summary.totalPatients ?? 0);
      setText('#dashboard-today-appointments', summary.appointmentsToday ?? 0);
      setText('#dashboard-upcoming-appointments', summary.upcomingAppointments ?? 0);
      setText('#dashboard-pending-invoices', summary.pendingInvoices ?? 0);
      setText('#dashboard-new-patients', summary.newPatientsThisMonth ?? 0);
      setText('#dashboard-completed-appointments', summary.completedAppointments ?? 0);
      setText('#dashboard-paid-amount', moneyINR(summary.paidAmount));
      setText('#dashboard-pending-amount', moneyINR(summary.pendingAmount));
      const paid = Number(summary.paidAmount) || 0;
      const billed = paid + (Number(summary.pendingAmount) || 0);
      const paidBar = $('#dashboard-paid-bar');
      if (paidBar) {
        paidBar.classList.toggle('hidden', !billed);
        paidBar.firstElementChild.style.width = (billed ? (paid / billed) * 100 : 0) + '%';
      }
      const list = $('#dashboard-upcoming-list');
      if (list) {
        list.replaceChildren();
        const items = summary.upcoming || [];
        if (!items.length) {
          const empty = document.createElement('li');
          empty.className = 'py-3 text-gray-500 dark:text-gray-400';
          empty.textContent = 'No upcoming appointments. New requests appear here.';
          list.appendChild(empty);
        } else {
          items.forEach((item) => {
            const li = document.createElement('li');
            li.className = 'flex items-center gap-4 py-3';
            const date = new Date(item.scheduledAt);
            const known = !Number.isNaN(date.getTime());
            const part = (options) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...options }).format(date);
            const line = (text, className) => {
              const el = document.createElement('p');
              el.className = className;
              el.textContent = text;
              return el;
            };
            const when = document.createElement('div');
            when.className = 'w-20 shrink-0 tabular-nums';
            when.append(
              line(known ? part({ timeStyle: 'short' }) : 'To confirm', 'font-semibold text-gray-900 dark:text-gray-50'),
              line(known ? part({ day: 'numeric', month: 'short' }) : '', 'text-sm text-gray-500 dark:text-gray-400')
            );
            const who = document.createElement('div');
            who.className = 'min-w-0 flex-1';
            who.append(
              line(item.patient || 'Patient', 'font-semibold text-gray-900 dark:text-gray-50'),
              line((item.doctor || 'Doctor') + ', ' + (item.department || 'Department'), 'text-sm text-gray-600 dark:text-gray-300')
            );
            li.append(when, who, statusPill(item.status || 'Requested'));
            list.appendChild(li);
          });
        }
      }
      if (status) status.textContent = 'Updated ' + new Intl.DateTimeFormat('en-IN', { timeStyle: 'short' }).format(new Date());
    } catch (error) {
      if (status) {
        status.textContent = 'Could not refresh dashboard: ' + error.message;
        status.classList.add('text-red-300');
      }
    }
  }

  function reloadBackendData() {
    if (!api.token) return;
    loadDashboard();
    loadMessageRecipients();
    loadPatients(patientSearch?.value.trim() || '');
    loadInvoices();
    loadAppointments();
    if (window.__healthcrmUser?.role === 'Administrator') {
      api.get('/api/users').then((data) => renderUsers(data.users || [])).catch((error) => showStatus('#create-user-status', error.message, true));
    }
  }

  // The classic inline module owns currentUser; this event is raised after sign-in/session restore.
  window.addEventListener('healthcrm:authenticated', () => {
    const stored = sessionStorage.getItem('crmUser');
    try { window.__healthcrmUser = stored ? JSON.parse(stored) : null; } catch { window.__healthcrmUser = null; }
    reloadBackendData();
  });

  // Keep role-based action visibility in sync with the signed-in user.
  const stored = sessionStorage.getItem('crmUser');
  try { window.__healthcrmUser = stored ? JSON.parse(stored) : null; } catch { window.__healthcrmUser = null; }

  document.getElementById('sidebar-nav')?.addEventListener('click', (event) => {
    const page = event.target.closest('[data-page]')?.dataset.page;
    if (page === 'dashboard') loadDashboard();
    if (page === 'messages') { loadMessageRecipients(); loadInternalMessages(); }
    if (page === 'patients') loadPatients(patientSearch?.value.trim() || '');
    if (page === 'billing') loadInvoices();
    if (page === 'appointments') loadAppointments();
  });
})();
