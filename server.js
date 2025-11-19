import http from 'http';
import fs from 'fs';
import path from 'path';
import formidable from 'formidable';
import {Transform} from 'stream';
import csv from 'csv-parser';
import __dirname from './__dirname';




const PORT = 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');

// Убедимся, что папка uploads существует
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR);
}

// === Потоки трансформации для CSV обработки (из предыдущего примера) ===

// Функция для создания нового потока трансформации для фильтрации
const createFilterTransform = () => new Transform({
  objectMode: true,
  transform(row, encoding, callback) {
    // В этом примере, если есть поле 'age' и оно больше 18
    if (row.age && parseInt(row.age) > 18) {
      row.isAdult = 'Yes';
      this.push(row);
    }
    callback();
  }
});

// Поток трансформации для сбора результатов в массив
const resultsCollector = (resultsArray) => new Transform({
  objectMode: true,
  transform(row, encoding, callback) {
    resultsArray.push(row);
    callback();
  }
});

// === HTTP сервер ===
const server = http.createServer((req, res) => {
  // 1. Обслуживание HTML-страницы с формой
  if (req.method === 'GET' && req.url === '/') {
    fs.readFile(path.join(__dirname, 'index.html'), (err, data) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        return res.end('Error loading index.html');
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(data);
    });
  }
  // 2. Обслуживание script.js
  else if (req.method === 'GET' && req.url === '/script.js') {
    fs.readFile(path.join(__dirname, 'script.js'), (err, data) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        return res.end('Error loading script.js');
      }
      res.writeHead(200, { 'Content-Type': 'application/javascript' });
      res.end(data);
    });
  }
  // 3. Обработка загрузки файла
  else if (req.method === 'POST' && req.url === '/upload') {
    const form = formidable({
      uploadDir: UPLOAD_DIR, // Временное расположение для загруженных файлов
      keepExtensions: true,  // Сохранять расширения файлов
      maxFileSize: 10 * 1024 * 1024, // Максимальный размер файла: 10MB
      multiples: false       // Разрешить загрузку только одного файла
    });

    form.parse(req, (err, fields, files) => {
      if (err) {
        console.error('File upload error:', err);
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Failed to upload file.', details: err.message }));
      }

      // Проверяем, что файл был загружен и имеет ожидаемое имя поля (csvFile)
      const uploadedFile = files.csvFile ? (Array.isArray(files.csvFile) ? files.csvFile[0] : files.csvFile) : null;

      if (!uploadedFile) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'No file uploaded or field name mismatch. Expected "csvFile".' }));
      }

      // Проверяем тип файла
      if (uploadedFile.mimetype !== 'text/csv' && !uploadedFile.originalFilename.endsWith('.csv')) {
        // Удаляем загруженный файл, если он не CSV
        fs.unlink(uploadedFile.filepath, (unlinkErr) => {
          if (unlinkErr) console.error('Error deleting non-CSV file:', unlinkErr);
        });
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Only CSV files are allowed.' }));
      }

      const originalFileName = uploadedFile.originalFilename;
      const uploadedFilePath = uploadedFile.filepath; // formidable уже переместил файл во временное место в UPLOAD_DIR

      console.log(`Uploaded file: ${originalFileName}`);
      console.log(`Path: ${uploadedFilePath}`);

      // --- Начинаем потоковую обработку загруженного CSV файла ---
      const processedResults = []; // Массив для сбора обработанных данных
      const resultsStream = resultsCollector(processedResults);
      const filterTransform = createFilterTransform();

      fs.createReadStream(uploadedFilePath)
        .pipe(csv())
        .pipe(filterTransform)
        .pipe(resultsStream)
        .on('finish', () => {
          console.log(`CSV processing finished for ${originalFileName}. Processed ${processedResults.length} records.`);

          // Очистка: удаляем загруженный файл после обработки
          fs.unlink(uploadedFilePath, (unlinkErr) => {
            if (unlinkErr) console.error('Error deleting uploaded file:', unlinkErr);
          });

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            message: `File "${originalFileName}" processed successfully.`,
            recordsCount: processedResults.length,
            processedData: processedResults
          }));
        })
        .on('error', (processingErr) => {
          console.error(`Error processing CSV file ${originalFileName}:`, processingErr);

          // Очистка: удаляем загруженный файл в случае ошибки обработки
          fs.unlink(uploadedFilePath, (unlinkErr) => {
            if (unlinkErr) console.error('Error deleting uploaded file after processing error:', unlinkErr);
          });

          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Failed to process CSV file "${originalFileName}".`, details: processingErr.message }));
        });
    });
  }
  // 4. 404 Not Found для других запросов
  else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  }
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}/`);
  console.log(`Uploads directory: ${UPLOAD_DIR}`);
});


