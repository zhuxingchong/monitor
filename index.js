const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const si = require('systeminformation');

const app = express();
app.use(express.json());
const server = http.createServer(app);
const io = socketIo(server);

app.set('view engine', 'ejs');
app.set('views', __dirname + '/views');

app.get('/', (req, res) => {
  res.render('index');
});

const { execSync } = require('child_process');

app.post('/kill-process', (req, res) => {
  const { pid } = req.body;
  
  if (!pid || typeof pid !== 'number') {
    return res.json({ success: false, error: '无效的进程ID' });
  }
  
  try {
    // 在macOS上使用kill命令关闭进程
    execSync(`kill ${pid}`);
    res.json({ success: true });
  } catch (error) {
    console.error('Error killing process:', error);
    res.json({ success: false, error: '关闭进程失败' });
  }
});

io.on('connection', (socket) => {
  console.log('New client connected');
  
  const sendSystemData = async () => {
    try {
      const [cpu, mem, disk, os, net] = await Promise.all([
        si.currentLoad(),
        si.mem(),
        si.fsSize(),
        si.osInfo(),
        si.networkStats()
      ]);
      
      // 尝试获取进程信息
      let processes = null;
      try {
        processes = await si.processes();
        console.log('Processes data structure:', Object.keys(processes));
        if (processes.list) {
          console.log('Number of processes:', processes.list.length);
          if (processes.list.length > 0) {
            console.log('First process:', processes.list[0]);
          }
        }
      } catch (error) {
        console.error('Error fetching processes:', error);
      }
      
      const systemData = {
        cpu: {
          load: cpu.currentLoad,
          cores: cpu.cpus.length
        },
        memory: {
          total: mem.total,
          used: mem.used,
          free: mem.free
        },
        disk: {
          total: disk[0].size,
          used: disk[0].used,
          free: disk[0].available
        },
        os: {
          name: os.distro,
          version: os.release,
          uptime: os.uptime
        },
        network: {
          tx_sec: net[0].tx_sec,
          rx_sec: net[0].rx_sec
        },
        processes: processes
      };
      
      socket.emit('systemData', systemData);
    } catch (error) {
      console.error('Error fetching system data:', error);
    }
  };
  
  sendSystemData();
  const interval = setInterval(sendSystemData, 1000);
  
  socket.on('disconnect', () => {
    console.log('Client disconnected');
    clearInterval(interval);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
