package com.cuevas.storygrade

import android.content.Context
import android.graphics.*
import android.view.View
import android.widget.FrameLayout
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.Observer
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView
import expo.modules.kotlin.viewevent.EventDispatcher
import java.io.File

class StoryGradeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CuevasStoryGrade")
    View(StoryGradeView::class) {
      Events("onReady", "onFailure")
      Prop("grade") { view: StoryGradeView, grade: List<Double> -> view.setGrade(grade) }
      Prop("facing") { view: StoryGradeView, facing: String -> view.setFacing(facing) }
      AsyncFunction("capture") { view: StoryGradeView, expected: List<Double> -> view.capture(expected) }
      OnViewDestroys { view: StoryGradeView -> view.release() }
    }
  }
}

class StoryGradeView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true
  private val onReady by EventDispatcher<Unit>()
  private val onFailure by EventDispatcher<Unit>()
  private val preview = PreviewView(context).apply {
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  private val layer = FrameLayout(context)
  private var grade = emptyList<Double>()
  private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
  private var front = false
  private var generation = 0
  private var provider: ProcessCameraProvider? = null
  private var useCase: Preview? = null
  private val observer = Observer<PreviewView.StreamState> {
    if (it == PreviewView.StreamState.STREAMING) onReady(Unit)
  }
  init {
    layer.addView(preview, FrameLayout.LayoutParams(-1, -1))
    addView(layer, FrameLayout.LayoutParams(-1, -1))
  }
  fun setGrade(values: List<Double>) {
    if (values.size != 20) return
    grade = values
    val m = FloatArray(20) { i -> (values[i] * (if (i % 5 == 4) 255 else 1)).toFloat() }
    paint.colorFilter = ColorMatrixColorFilter(m)
    layer.setLayerType(View.LAYER_TYPE_HARDWARE, paint)
    layer.setLayerPaint(paint)
    layer.invalidate()
  }
  fun setFacing(facing: String) {
    if (front == (facing == "front")) return
    front = facing == "front"
    if (isAttachedToWindow) start()
  }
  override fun onAttachedToWindow() { super.onAttachedToWindow(); start() }
  override fun onDetachedFromWindow() { release(); super.onDetachedFromWindow() }
  fun release() {
    generation++
    preview.previewStreamState.removeObserver(observer)
    useCase?.let { provider?.unbind(it) }
    useCase = null
  }
  private fun start() {
    release()
    val ticket = generation
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      if (ticket != generation || !isAttachedToWindow) return@addListener
      try {
        val owner = appContext.currentActivity as LifecycleOwner
        val p = future.get()
        val camera = Preview.Builder().setTargetAspectRatio(androidx.camera.core.AspectRatio.RATIO_16_9).build()
        provider = p
        useCase = camera
        camera.setSurfaceProvider(preview.surfaceProvider)
        p.bindToLifecycle(owner, if (front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA, camera)
        preview.previewStreamState.observe(owner, observer)
      } catch (e: Exception) { onFailure(Unit) }
    }, ContextCompat.getMainExecutor(context))
  }
  fun capture(expected: List<Double>): String {
    check(expected == grade && preview.previewStreamState.value == PreviewView.StreamState.STREAMING)
    // PreviewView's bitmap includes the lens transform and crop, not its parent's color layer.
    val raw = checkNotNull(preview.bitmap)
    val graded = Bitmap.createBitmap(raw.width, raw.height, Bitmap.Config.ARGB_8888)
    try {
      Canvas(graded).drawBitmap(raw, null, Rect(0, 0, graded.width, graded.height), paint)
      val file = File.createTempFile("cuevas-graded-", ".jpg", context.cacheDir)
      file.outputStream().use { check(graded.compress(Bitmap.CompressFormat.JPEG, 97, it)) }
      return android.net.Uri.fromFile(file).toString()
    } finally { raw.recycle(); graded.recycle() }
  }
}
