import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button.jsx'
import { Input } from '@/components/ui/input.jsx'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card.jsx'
import { Progress } from '@/components/ui/progress.jsx'
import { Upload, Download, Play, Volume2, Loader2, X, RotateCcw } from 'lucide-react'
import { useFFmpeg } from './hooks/useFFmpeg'
import './App.css'

function App() {
  const [selectedFile, setSelectedFile] = useState(null)
  const [volume, setVolume] = useState(50)
  const [isProcessing, setIsProcessing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [remainingTime, setRemainingTime] = useState(0)
  const [processedVideoUrl, setProcessedVideoUrl] = useState(null)
  const [processedBlob, setProcessedBlob] = useState(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [videoInfo, setVideoInfo] = useState(null)
  const [processedVideoInfo, setProcessedVideoInfo] = useState(null)
  const fileInputRef = useRef(null)
  
  const { isLoaded, isLoading, load, adjustVolume, getVideoInfo, cleanup } = useFFmpeg()

  useEffect(() => {
    // Load FFmpeg when component mounts
    load().catch(console.error)
  }, [])

  const handleFileSelect = async (file) => {
    if (file && file.type.startsWith('video/')) {
      setSelectedFile(file)
      setProcessedVideoUrl(null)
      setProcessedBlob(null)
      setProcessedVideoInfo(null)
      
      // Get video info
      try {
        if (isLoaded) {
          const info = await getVideoInfo(file)
          setVideoInfo(info)
        }
      } catch (error) {
        console.error('Error getting video info:', error)
        setVideoInfo({
          duration: 0,
          size: file.size,
          codec: file.type,
          name: file.name
        })
      }
    } else {
      alert('動画ファイルを選択してください。')
    }
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragOver(false)
    const files = e.dataTransfer.files
    if (files.length > 0) {
      handleFileSelect(files[0])
    }
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    setIsDragOver(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    setIsDragOver(false)
  }

  const handleFileInputChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      handleFileSelect(file)
    }
  }

  const handleVolumeChange = (e) => {
    const value = parseInt(e.target.value)
    if (value >= 1 && value <= 100) {
      setVolume(value)
    }
  }

  const processVideo = async () => {
    if (!selectedFile) {
      alert('動画ファイルを選択してください。')
      return
    }

    if (!isLoaded) {
      alert('FFmpegの読み込みが完了していません。しばらくお待ちください。')
      return
    }

    setIsProcessing(true)
    setProgress(0)
    setRemainingTime(0)

    try {
      const startTime = Date.now()
      
      const blob = await adjustVolume(selectedFile, volume, (progressValue) => {
        setProgress(progressValue)
        
        // Estimate remaining time based on progress
        const elapsed = (Date.now() - startTime) / 1000
        const estimatedTotal = elapsed / (progressValue / 100)
        const remaining = Math.max(0, estimatedTotal - elapsed)
        setRemainingTime(remaining)
      })

      // Create URL for download
      const url = URL.createObjectURL(blob)
      setProcessedVideoUrl(url)
      setProcessedBlob(blob)
      
      // Set processed video info
      setProcessedVideoInfo({
        duration: videoInfo?.duration || 0,
        size: blob.size,
        codec: 'video/mp4',
        name: `adjusted_${selectedFile.name}`
      })

    } catch (error) {
      console.error('Error processing video:', error)
      alert('動画の処理中にエラーが発生しました。')
    } finally {
      setIsProcessing(false)
    }
  }

  const downloadVideo = () => {
    if (processedVideoUrl && processedBlob) {
      const a = document.createElement('a')
      a.href = processedVideoUrl
      a.download = `adjusted_${selectedFile.name}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
  }

  const resetVideo = () => {
    // UIをリセット
    setSelectedFile(null)
    setVideoInfo(null)
    setProcessedVideoUrl(null)
    setProcessedBlob(null)
    setProcessedVideoInfo(null)
    setProgress(0)
    setRemainingTime(0)
    
    // ファイル入力をリセット
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    
    // ffmpeg.wasmの仮想ファイルシステムをクリーンアップ
    cleanup()
  }

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="min-h-screen bg-white p-4">
      <div className="max-w-4xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">動画音量調整ツール</h1>
          <p className="text-gray-600">シンプルで使いやすい動画の音量調整ツールです</p>
          {isLoading && (
            <div className="flex items-center justify-center mt-4 text-blue-600">
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              FFmpegを読み込み中...
            </div>
          )}
          {!isLoaded && !isLoading && (
            <div className="text-yellow-600 mt-4">
              FFmpegの読み込みが必要です
            </div>
          )}
        </header>

        <div className="space-y-6">
          {/* ファイル読み込みエリア */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="w-5 h-5" />
                動画ファイルの読み込み
                {selectedFile && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={resetVideo}
                    className="ml-auto"
                  >
                    <RotateCcw className="w-4 h-4 mr-1" />
                    リセット
                  </Button>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div
                className={`drag-drop-area p-8 text-center cursor-pointer ${
                  isDragOver ? 'drag-over' : ''
                }`}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                {selectedFile ? (
                  <div>
                    <p className="text-lg mb-2 text-green-600 font-medium">
                      ✓ {selectedFile.name}
                    </p>
                    <p className="text-sm text-gray-500">
                      別のファイルを選択するか、上のリセットボタンをクリック
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-lg mb-2">
                      ここに動画ファイルをドラッグ&ドロップ
                    </p>
                    <p className="text-sm text-gray-500">
                      またはクリックしてファイルを選択
                    </p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
              </div>
              
              {selectedFile && videoInfo && (
                <div className="video-info-card mt-4">
                  <h3 className="font-semibold mb-2">ファイル情報</h3>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-gray-600">ファイル名:</span>
                      <p className="font-medium">{videoInfo.name}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">ファイルサイズ:</span>
                      <p className="font-medium">{formatFileSize(videoInfo.size)}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">ファイル形式:</span>
                      <p className="font-medium">{videoInfo.codec}</p>
                    </div>
                    {videoInfo.duration > 0 && (
                      <div>
                        <span className="text-gray-600">長さ:</span>
                        <p className="font-medium">{formatDuration(videoInfo.duration)}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 音量調整エリア */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Volume2 className="w-5 h-5" />
                音量調整
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    希望の音量 (1-100dB)
                  </label>
                  <Input
                    type="number"
                    min="1"
                    max="100"
                    value={volume}
                    onChange={handleVolumeChange}
                    className="w-32"
                  />
                </div>
                <Button
                  onClick={processVideo}
                  disabled={!selectedFile || isProcessing}
                  className="w-full"
                >
                  <Play className="w-4 h-4 mr-2" />
                  {isProcessing ? '処理中...' : '音量調整を開始'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 進捗表示エリア */}
          {isProcessing && (
            <Card>
              <CardHeader>
                <CardTitle>処理進捗</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <Progress value={progress} className="w-full" />
                  <div className="flex justify-between text-sm text-gray-600">
                    <span>{progress}% 完了</span>
                    <span>残り約 {remainingTime.toFixed(1)} 秒</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ダウンロードエリア */}
          {processedVideoUrl && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Download className="w-5 h-5" />
                  処理完了
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <p className="text-green-600 font-medium">
                    音量調整が完了しました！
                  </p>
                  
                  {processedVideoInfo && (
                    <div className="video-info-card">
                      <h3 className="font-semibold mb-2">調整後の動画情報</h3>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-gray-600">ファイル名:</span>
                          <p className="font-medium">{processedVideoInfo.name}</p>
                        </div>
                        <div>
                          <span className="text-gray-600">ファイルサイズ:</span>
                          <p className="font-medium">{formatFileSize(processedVideoInfo.size)}</p>
                        </div>
                        <div>
                          <span className="text-gray-600">ファイル形式:</span>
                          <p className="font-medium">{processedVideoInfo.codec}</p>
                        </div>
                        {processedVideoInfo.duration > 0 && (
                          <div>
                            <span className="text-gray-600">長さ:</span>
                            <p className="font-medium">{formatDuration(processedVideoInfo.duration)}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  
                  <Button onClick={downloadVideo} className="w-full">
                    <Download className="w-4 h-4 mr-2" />
                    調整済み動画をダウンロード
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

export default App

