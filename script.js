document.getElementById('uploadForm').addEventListener('submit', async function(event) {
            event.preventDefault(); // Предотвратить стандартную отправку формы
console.log('clickEvent')
            const fileInput = document.getElementById('csvFile');
            const file = fileInput.files[0];
            const responseDiv = document.getElementById('response');
            responseDiv.innerHTML = '<p>Processing...</p>';

            if (!file) {
                responseDiv.innerHTML = '<p class="error">Please select a file first.</p>';
                return;
            }

            if (file.type !== 'text/csv' && !file.name.endsWith('.csv')) {
                responseDiv.innerHTML = '<p class="error">Please upload a valid CSV file.</p>';
                return;
            }

            const formData = new FormData();
            formData.append('csvFile', file); // Имя поля 'csvFile' должно совпадать с server.js

            try {
                const res = await fetch('/upload', {
                    method: 'POST',
                    body: formData
                });

                const data = await res.json(); // Ожидаем JSON ответ от сервера

                if (res.ok) {
                    responseDiv.innerHTML = `
                        <p><strong>Status:</strong> Success!</p>
                        <p><strong>Message:</strong> ${data.message}</p>
                        <p><strong>Records Processed:</strong> ${data.recordsCount}</p>
                        <h3>Processed Data:</h3>
                        <pre>${JSON.stringify(data.processedData, null, 2)}</pre>
                    `;
                } else {
                    responseDiv.innerHTML = `
                        <p class="error"><strong>Error:</strong> ${data.error || 'Unknown error'}</p>
                        <p><strong>Details:</strong> ${data.details || 'No details provided'}</p>
                    `;
                }
            } catch (error) {
                console.error('Fetch error:', error);
                responseDiv.innerHTML = `<p class="error">An unexpected network error occurred: ${error.message}</p>`;
            }
        });
